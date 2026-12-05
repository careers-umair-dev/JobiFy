const User = require("../models/User");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { sendPasswordResetOtp } = require("../config/mailer");

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: "60d",
  });
};

const register = async (req, res) => {
  try {
    const { name, email, password, avatar, role } = req.body;
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ message: "Name, email and password are required" });
    }
    if (!["jobseeker", "employer"].includes(role)) {
      return res.status(400).json({ message: "Select a valid role" });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters" });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const userExists = await User.findOne({ email: normalizedEmail });

    if (userExists) {
      return res.status(400).json({ message: "User already exists" });
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password,
      avatar,
      role,
    });

    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      token: generateToken(user._id),
      companyName: user.companyName || "",
      companyDescription: user.companyDescription || "",
      companyLogo: user.companyLogo || "",
      resume: user.resume || "",
      headline: user.headline || "",
      phone: user.phone || "",
      location: user.location || "",
      experience: user.experience || "",
      education: user.education || "",
      portfolioUrl: user.portfolioUrl || "",
      userDesc: user.userDesc || "",
      userSkills: user.userSkills || [],
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email?.trim() || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }
    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: "Invalid Email or Password." });
    }

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user._id),
      avatar: user.avatar || "",
      companyName: user.companyName || "",
      companyDescription: user.companyDescription || "",
      companyLogo: user.companyLogo || "",
      resume: user.resume || "",
      headline: user.headline || "",
      phone: user.phone || "",
      location: user.location || "",
      experience: user.experience || "",
      education: user.education || "",
      portfolioUrl: user.portfolioUrl || "",
      userDesc: user.userDesc || "",
      userSkills: user.userSkills || [],
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const getMe = async (req, res) => {
  res.json(req.user);
};

const hashOtp = (otp) => crypto.createHash("sha256").update(String(otp)).digest("hex");

const sendPasswordOtp = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    if (!email) return res.status(400).json({ message: "Email is required" });

    const user = await User.findOne({ email }).select("+resetOtpHash +resetOtpExpires");
    if (user) {
      const otp = crypto.randomInt(100000, 1000000).toString();
      user.resetOtpHash = hashOtp(otp);
      user.resetOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
      await user.save();
      await sendPasswordResetOtp(email, otp);
    }

    res.json({ message: "If an account exists for this email, an OTP has been sent." });
  } catch (error) {
    res.status(500).json({ message: "Unable to send password reset OTP" });
  }
};

const verifyPasswordOtp = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const otp = String(req.body.otp || "");
    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: "Valid email and 6-digit OTP are required" });
    }

    const user = await User.findOne({ email }).select("+resetOtpHash +resetOtpExpires");
    if (
      !user ||
      !user.resetOtpHash ||
      !user.resetOtpExpires ||
      user.resetOtpExpires.getTime() < Date.now() ||
      crypto.timingSafeEqual(
        Buffer.from(hashOtp(otp)),
        Buffer.from(user.resetOtpHash)
      ) === false
    ) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    const resetToken = jwt.sign(
      { id: user._id, purpose: "password-reset", otpHash: user.resetOtpHash },
      process.env.JWT_SECRET,
      { expiresIn: "10m" }
    );

    res.json({ resetToken });
  } catch (error) {
    res.status(500).json({ message: "Unable to verify OTP" });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { resetToken, password } = req.body;
    if (!resetToken || !password || password.length < 8) {
      return res.status(400).json({ message: "A valid reset token and 8-character password are required" });
    }

    const decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
    if (decoded.purpose !== "password-reset") {
      return res.status(400).json({ message: "Invalid reset token" });
    }

    const user = await User.findById(decoded.id).select("+resetOtpHash");
    if (!user || user.resetOtpHash !== decoded.otpHash) {
      return res.status(400).json({ message: "Reset token is no longer valid" });
    }

    user.password = password;
    user.resetOtpHash = undefined;
    user.resetOtpExpires = undefined;
    await user.save();

    res.json({ message: "Password reset successfully" });
  } catch (error) {
    res.status(400).json({ message: "Invalid or expired reset token" });
  }
};

module.exports = {
  register,
  login,
  getMe,
  sendPasswordOtp,
  verifyPasswordOtp,
  resetPassword,
};
