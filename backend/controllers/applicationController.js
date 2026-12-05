const Application = require("../models/Application");
const Job = require("../models/Job");

exports.applyToJob = async (req, res) => {
  try {
    if (req.user.role !== "jobseeker") {
      return res.status(403).json({ message: "Only job seekers can apply" });
    }
    if (!req.user.resume) {
      return res.status(400).json({
        message: "Please upload or add a resume in your profile before applying.",
        code: "RESUME_REQUIRED",
      });
    }

    const job = await Job.findById(req.params.jobId);
    if (!job) {
      return res.status(404).json({ message: "Job not found" });
    }
    if (job.isClosed) {
      return res.status(400).json({ message: "This job is no longer accepting applications" });
    }

    const existing = await Application.findOne({
      job: req.params.jobId,
      applicant: req.user._id,
    });

    if (existing) {
      return res.status(400).json({ message: "Already applied to this job" });
    }

    const application = await Application.create({
      job: req.params.jobId,
      applicant: req.user._id,
      resume: req.user.resume,
      coverLetter: req.body.coverLetter?.trim()?.slice(0, 5000) || "",
    });

    res.status(201).json(application);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getMyApplications = async (req, res) => {
  try {
    const applications = await Application.find({
      applicant: req.user._id,
    })
      .populate({
        path: "job",
        select: "title company location type",
        populate: {
          path: "company",
          select: "name companyName companyLogo",
        },
      })
      .sort({ createdAt: -1 });
    res.json(applications.filter((application) => application.job));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getApplicantsForJob = async (req, res) => {
  try {
    const job = await Job.findById(req.params.jobId);

    if (!job || job.company.toString() !== req.user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Not authorized to view Applicants." });
    }

    const applications = await Application.find({ job: req.params.jobId })
      .populate("job", "title location category type")
      .populate("applicant", "name email avatar resume");

    res.json(applications);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getApplicationById = async (req, res) => {
  try {
    const application = await Application.findById(req.params.id)
      .populate("job", "title company")
      .populate("applicant", "name email avatar resume");

    if (!application) {
      return res.status(404).json({ message: "Application not found" });
    }

    const isApplicant =
      application.applicant._id.toString() === req.user._id.toString();
    const isEmployer =
      application.job.company &&
      application.job.company.toString() === req.user._id.toString();

    if (!isApplicant && !isEmployer) {
      return res.status(403).json({ message: "Not authorized to view this application" });
    }

    res.json(application);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = ["Applied", "In Review", "Rejected", "Accepted"];
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid application status" });
    }
    const application = await Application.findById(req.params.id).populate(
      "job"
    );

    if (
      !application ||
      application.job.company.toString() !== req.user._id.toString()
    ) {
      return res
        .status(403)
        .json({ message: "Not authorized to update application status" });
    }

    application.status = status;
    await application.save();

    res.json({ message: "Application status updated", status });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
