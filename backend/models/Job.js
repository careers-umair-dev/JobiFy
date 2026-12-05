const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 10000 },
    requirements: { type: String, required: true, trim: true, maxlength: 10000 },
    location: { type: String, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 80 },
    type: {
      type: String,
      enum: ["Remote", "Full-Time", "Part-Time", "Internship", "Contract"],
      required: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    salaryMin: { type: Number },
    salaryMax: {
      type: Number,
      validate: {
        validator: function (value) {
          return this.salaryMin == null || value >= this.salaryMin;
        },
        message: "salaryMax must be greater than or equal to salaryMin",
      },
    },
    isClosed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Job", jobSchema);
