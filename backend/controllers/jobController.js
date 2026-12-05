const Job = require("../models/Job");
const User = require("../models/User");
const Application = require("../models/Application");
const SavedJob = require("../models/SavedJobs");
const { demoJobs } = require("../scripts/seedDemoJobs");

exports.createJob = async (req, res) => {
  try {
    if (req.user.role !== "employer") {
      return res.status(403).json({ message: "Only employer can post job." });
    }
    const allowedFields = [
      "title",
      "description",
      "requirements",
      "location",
      "category",
      "type",
      "salaryMin",
      "salaryMax",
    ];
    const payload = Object.fromEntries(
      allowedFields.filter((field) => req.body[field] !== undefined).map((field) => [field, req.body[field]])
    );
    const job = await Job.create({ ...payload, company: req.user._id });
    res.status(201).json(job);
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: Object.values(error.errors)[0].message });
    }
    res.status(500).json({ message: "Failed to create job" });
  }
};

exports.getJobs = async (req, res) => {
  const { keyword, location, category, type, minSalary, maxSalary, sort = "newest", page = 1, limit = 20 } =
    req.query;
  const query = {
    isClosed: false,
    ...(keyword && {
      $or: [
        { title: { $regex: keyword, $options: "i" } },
        { description: { $regex: keyword, $options: "i" } },
        { location: { $regex: keyword, $options: "i" } },
      ],
    }),
    ...(location && { location: { $regex: location, $options: "i" } }),
    ...(category && { category }),
    ...(type && { type }),
  };

  if (minSalary || maxSalary) {
    query.$and = [];
    if (minSalary) {
      query.$and.push({ salaryMax: { $gte: Number(minSalary) } });
    }
    if (maxSalary) {
      query.$and.push({ salaryMin: { $lte: Number(maxSalary) } });
    }
    if (query.$and.length === 0) {
      delete query.$and;
    }
  }

  if (!process.env.MONGO_URI) {
    const kw = (keyword || "").toLowerCase();
    let fallbackJobs = demoJobs
      .filter((job) => {
        if (kw && !`${job.title} ${job.description} ${job.category} ${job.location}`.toLowerCase().includes(kw)) return false;
        if (location && !job.location.toLowerCase().includes(location.toLowerCase())) return false;
        if (category && job.category !== category) return false;
        if (type && job.type !== type) return false;
        if (minSalary && job.salaryMax < Number(minSalary)) return false;
        if (maxSalary && job.salaryMin > Number(maxSalary)) return false;
        return true;
      })
      .map((job, index) => ({
        ...job,
        _id: `demo-job-${index + 1}`,
        company: { companyName: "JobiFy Partner Company" },
        isDemo: true,
        isSaved: false,
        applicationStatus: null,
        createdAt: new Date(Date.now() - index * 86400000).toISOString(),
      }));

    if (sort === "salary-high") fallbackJobs.sort((a, b) => b.salaryMax - a.salaryMax);
    if (sort === "oldest") fallbackJobs.reverse();

    const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
    const total = fallbackJobs.length;
    const paginated = fallbackJobs.slice((safePage - 1) * safeLimit, safePage * safeLimit);
    return res.json({
      jobs: paginated,
      pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
    });
  }

  try {
    const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 20));
    const sortOptions = sort === "salary-high"
      ? { salaryMax: -1, createdAt: -1 }
      : sort === "oldest"
        ? { createdAt: 1 }
        : { createdAt: -1 };

    const [jobs, total] = await Promise.all([
      Job.find(query)
        .populate("company", "name companyName companyLogo")
        .sort(sortOptions)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit),
      Job.countDocuments(query),
    ]);

    let savedJobIds = [];
    let appliedJobStatusMap = {};

    if (req.user?.role === "jobseeker") {
      const savedJobs = await SavedJob.find({ jobseeker: req.user._id }).select(
        "job"
      );
      savedJobIds = savedJobs.map((job) => String(job.job));
      const applications = await Application.find({ applicant: req.user._id }).select(
        "job status"
      );
      applications.forEach((application) => {
        appliedJobStatusMap[String(application.job)] = application.status;
      });
    }

    const jobsWithExtras = jobs.map((job) => {
      const jobIdStr = String(job._id);
      return {
        ...job.toObject(),
        isSaved: savedJobIds.includes(jobIdStr),
        applicationStatus: appliedJobStatusMap[jobIdStr] || null,
      };
    });
    res.json({
      jobs: jobsWithExtras,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getRecommendedJobs = async (req, res) => {
  try {
    if (req.user.role !== "jobseeker") {
      return res.status(403).json({ message: "Only job seekers can view recommendations" });
    }

    const profileText = [
      req.user.headline,
      req.user.userDesc,
      req.user.experience,
      req.user.education,
      ...(req.user.userSkills || []),
    ].filter(Boolean).join(" ").toLowerCase();

    const skills = (req.user.userSkills || []).map((skill) => skill.toLowerCase());
    let sourceJobs = [];

    if (!process.env.MONGO_URI) {
      sourceJobs = demoJobs.map((job, index) => ({
        ...job,
        _id: `demo-job-${index + 1}`,
        company: { companyName: "JobiFy Partner Company" },
        isDemo: true,
        createdAt: new Date(Date.now() - index * 86400000).toISOString(),
      }));
    } else {
      sourceJobs = await Job.find({ isClosed: false })
        .populate("company", "name companyName companyLogo")
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
    }

    const scoredJobs = sourceJobs.map((job) => {
      const searchable = `${job.title} ${job.category} ${job.description} ${job.requirements}`.toLowerCase();
      let score = 0;

      skills.forEach((skill) => {
        if (searchable.includes(skill)) score += 18;
      });

      if (profileText) {
        profileText.split(/\W+/).filter((word) => word.length >= 4).slice(0, 30).forEach((word) => {
          if (searchable.includes(word)) score += 2;
        });
      }

      if (req.user.location && job.location && job.location.toLowerCase().includes(req.user.location.toLowerCase())) {
        score += 12;
      }

      return { ...job, matchScore: Math.min(100, score) };
    });

    scoredJobs.sort((a, b) => b.matchScore - a.matchScore);
    res.json(scoredJobs.slice(0, 12));
  } catch (error) {
    res.status(500).json({ message: "Failed to load recommendations" });
  }
};

exports.getJobsEmployer = async (req, res) => {
  try {
    const userId = req.user._id;
    const { role } = req.user;

    if (role !== "employer") {
      return res.status(403).json({ message: "Access denied." });
    }

    const jobs = await Job.find({ company: userId })
      .populate("company", "name companyName companyLogo")
      .lean();

    const jobsWithApplicationCounts = await Promise.all(
      jobs.map(async (job) => {
        const applicationCount = await Application.countDocuments({
          job: job._id,
        });
        return { ...job, applicationCount };
      })
    );

    res.json(jobsWithApplicationCounts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getJobById = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id).populate(
      "company",
      "name companyName companyLogo"
    );

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    let applicationStatus = null;

    if (req.user?.role === "jobseeker") {
      const application = await Application.findOne({
        job: job._id,
        applicant: req.user._id,
      }).select("status");

      if (application) {
        applicationStatus = application.status;
      }
    }

    res.json({ ...job.toObject(), applicationStatus });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);

    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }

    if (job.company.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to update this job." });
    }

    const allowedFields = [
      "title",
      "description",
      "requirements",
      "location",
      "category",
      "type",
      "salaryMin",
      "salaryMax",
      "isClosed",
    ];
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) job[field] = req.body[field];
    });
    const updated = await job.save();
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    if (job.company.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to delete this job." });
    }

    await Promise.all([
      Application.deleteMany({ job: job._id }),
      SavedJob.deleteMany({ job: job._id }),
      job.deleteOne(),
    ]);
    res.json({ message: "Job deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.toggleCloseJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    if (job.company.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to close this job." });
    }
    job.isClosed = !job.isClosed;
    await job.save();
    res.json({ message: "Job marked as closed" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
