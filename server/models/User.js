const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false
    },
    // 'admin' is the Super Admin role. 'officer' (Field Officer) and 'dept_head'
    // (Department Head) were added in Phase 2.
    role: {
      type: String,
      enum: ['citizen', 'officer', 'dept_head', 'admin'],
      default: 'citizen'
    },
    // Staff assignment (officers/dept heads): which department they work in and
    // which ward(s) they cover. Ignored for citizens/admins.
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null
    },
    wards: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Ward'
      }
    ],
    complaintsCount: {
      type: Number,
      default: 0
    },
    // Hashes of currently-valid refresh tokens (rotating). Never store the
    // raw token. Each entry is invalidated on rotation or logout.
    refreshTokens: {
      type: [
        {
          _id: false,
          tokenHash: { type: String, required: true },
          expiresAt: { type: Date, required: true }
        }
      ],
      default: [],
      select: false
    }
  },
  {
    timestamps: true
  }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// Compare passwords
userSchema.methods.comparePassword = async function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Strip sensitive fields when serializing to JSON
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  delete obj.refreshTokens;
  return obj;
};

module.exports = mongoose.model('User', userSchema);
