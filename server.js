// server.js  ✅ FULL WORKING BACKEND (MongoDB Atlas + Express)
// -----------------------------------------------------------
// Features:
// ✅ Seeds default lead user: manikandan / admin123 (only once)
// ✅ Login API
// ✅ GET full DB: /api/db
// ✅ CRUD: Tasks, Feed, Milestones, Docs, Meetings, Users
// ✅ Password hashing using bcrypt
// ✅ Safe user output (no passwordHash leaked)

import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { nanoid } from "nanoid";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// -------------------- Mongo Connect --------------------
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.log("❌ Mongo Error:", err));

// -------------------- Schemas --------------------
const UserSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, index: true },
    name: String,
    username: { type: String, unique: true, index: true },
    passwordHash: String,
    role: { type: String, default: "member" },
    module: { type: String, default: "General" },
  },
  { timestamps: true }
);

const TaskSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, index: true },
    title: String,
    priority: String,
    module: String,
    assigneeId: String,
    status: String,
    creatorId: String,
    createdAt: String,
  },
  { timestamps: true }
);

const FeedSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, index: true },
    userId: String,
    userName: String,
    module: String,
    content: String,
    progress: Number,
    blockers: String,
    creatorId: String,
    timestamp: String,
  },
  { timestamps: true }
);

const MilestoneSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, index: true },
    title: String,
    date: String,
    progress: Number,
    description: String,
    creatorId: String,
  },
  { timestamps: true }
);

const DocSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, index: true },
    title: String,
    url: String,
    creatorId: String,
  },
  { timestamps: true }
);

const MeetingSchema = new mongoose.Schema(
  {
    id: { type: String, unique: true, index: true },
    title: String,
    date: String,
    notes: String,
    creatorId: String,
  },
  { timestamps: true }
);

// -------------------- Models --------------------
const User = mongoose.model("User", UserSchema);
const Task = mongoose.model("Task", TaskSchema);
const Feed = mongoose.model("Feed", FeedSchema);
const Milestone = mongoose.model("Milestone", MilestoneSchema);
const Doc = mongoose.model("Doc", DocSchema);
const Meeting = mongoose.model("Meeting", MeetingSchema);

// -------------------- Seed default lead once --------------------
async function seed() {
  try {
    const exists = await User.findOne({ username: "manikandan" }).lean();
    if (exists) return;

    const passwordHash = await bcrypt.hash("admin123", 10);
    await User.create({
      id: "admin-001",
      name: "Manikandan",
      username: "manikandan",
      passwordHash,
      role: "lead",
      module: "Management",
    });

    console.log("✅ Seeded admin: manikandan / admin123");
  } catch (err) {
    console.log("❌ Seed Error:", err);
  }
}
seed();

// -------------------- Helpers --------------------
function safeUser(u) {
  if (!u) return u;
  const { passwordHash, _id, __v, ...rest } = u;
  return rest;
}

function safeLean(u) {
  // u is already lean object
  const { passwordHash, _id, __v, ...rest } = u || {};
  return rest;
}

// -------------------- Routes --------------------
app.get("/", (req, res) => res.send("Cognify Backend Running 🚀"));

// ✅ Load full DB (used by frontend)
app.get("/api/db", async (req, res) => {
  try {
    const [users, tasks, feed, milestones, docs, meetings] = await Promise.all([
      User.find({}, { _id: 0, passwordHash: 0, __v: 0 }).lean(),
      Task.find({}, { _id: 0, __v: 0 }).lean(),
      Feed.find({}, { _id: 0, __v: 0 }).lean(),
      Milestone.find({}, { _id: 0, __v: 0 }).lean(),
      Doc.find({}, { _id: 0, __v: 0 }).lean(),
      Meeting.find({}, { _id: 0, __v: 0 }).lean(),
    ]);

    res.json({ users, tasks, feed, milestones, docs, meetings });
  } catch (err) {
    res.status(500).json({ error: "DB load failed", details: err.message });
  }
});

// ✅ Login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: "username & password required" });
    }

    const user = await User.findOne({ username }).lean();
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    res.json(safeLean(user));
  } catch (err) {
    res.status(500).json({ error: "Login failed", details: err.message });
  }
});

// -------------------- USERS (Lead can add/delete users) --------------------
app.post("/api/users", async (req, res) => {
  try {
    const u = req.body || {};
    if (!u.name || !u.username || !u.password) {
      return res
        .status(400)
        .json({ error: "name, username, password required" });
    }

    const exists = await User.findOne({ username: u.username });
    if (exists) return res.status(409).json({ error: "username already exists" });

    const passwordHash = await bcrypt.hash(u.password, 10);

    const created = await User.create({
      id: u.id || "U-" + nanoid(6).toUpperCase(),
      name: u.name,
      username: u.username,
      passwordHash,
      role: u.role || "member",
      module: u.module || "General",
    });

    res.json(safeUser(created.toObject()));
  } catch (err) {
    res.status(500).json({ error: "User create failed", details: err.message });
  }
});

app.delete("/api/users/:id", async (req, res) => {
  try {
    await User.deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "User delete failed", details: err.message });
  }
});

// Optional: update user fields (not password)
app.patch("/api/users/:id", async (req, res) => {
  try {
    const body = { ...(req.body || {}) };
    delete body.password;
    delete body.passwordHash;

    const updated = await User.findOneAndUpdate(
      { id: req.params.id },
      { $set: body },
      { new: true, projection: { _id: 0, passwordHash: 0, __v: 0 } }
    ).lean();

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "User update failed", details: err.message });
  }
});

// -------------------- TASKS --------------------
app.post("/api/tasks", async (req, res) => {
  try {
    const t = req.body || {};
    if (!t.title) return res.status(400).json({ error: "title required" });

    const task = await Task.create({
      id: "T-" + nanoid(5).toUpperCase(),
      title: t.title,
      priority: t.priority || "medium",
      module: t.module || "General",
      assigneeId: t.assigneeId || "",
      status: t.status || "todo",
      creatorId: t.creatorId || "",
      createdAt: new Date().toISOString(),
    });

    res.json(task.toObject({ versionKey: false }));
  } catch (err) {
    res.status(500).json({ error: "Task create failed", details: err.message });
  }
});

app.patch("/api/tasks/:id", async (req, res) => {
  try {
    const updated = await Task.findOneAndUpdate(
      { id: req.params.id },
      { $set: req.body },
      { new: true }
    ).lean();

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: "Task update failed", details: err.message });
  }
});

app.delete("/api/tasks/:id", async (req, res) => {
  try {
    await Task.deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Task delete failed", details: err.message });
  }
});

// -------------------- FEED --------------------
app.post("/api/feed", async (req, res) => {
  try {
    const f = req.body || {};
    if (!f.content) return res.status(400).json({ error: "content required" });

    const item = await Feed.create({
      id: "F-" + Date.now(),
      userId: f.userId || "",
      userName: f.userName || "Unknown",
      module: f.module || "General",
      content: f.content,
      progress: Number(f.progress || 0),
      blockers: f.blockers || "",
      creatorId: f.creatorId || f.userId || "",
      timestamp: new Date().toISOString(),
    });

    res.json(item.toObject({ versionKey: false }));
  } catch (err) {
    res.status(500).json({ error: "Feed create failed", details: err.message });
  }
});

app.delete("/api/feed/:id", async (req, res) => {
  try {
    await Feed.deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Feed delete failed", details: err.message });
  }
});

// -------------------- MILESTONES --------------------
app.post("/api/milestones", async (req, res) => {
  try {
    const m = req.body || {};
    if (!m.title) return res.status(400).json({ error: "title required" });

    const item = await Milestone.create({
      id: "M-" + Date.now(),
      title: m.title,
      date: m.date || "",
      progress: Number(m.progress || 0),
      description: m.description || "",
      creatorId: m.creatorId || "",
    });

    res.json(item.toObject({ versionKey: false }));
  } catch (err) {
    res
      .status(500)
      .json({ error: "Milestone create failed", details: err.message });
  }
});

app.patch("/api/milestones/:id", async (req, res) => {
  try {
    const updated = await Milestone.findOneAndUpdate(
      { id: req.params.id },
      { $set: req.body },
      { new: true }
    ).lean();

    res.json(updated);
  } catch (err) {
    res
      .status(500)
      .json({ error: "Milestone update failed", details: err.message });
  }
});

app.delete("/api/milestones/:id", async (req, res) => {
  try {
    await Milestone.deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res
      .status(500)
      .json({ error: "Milestone delete failed", details: err.message });
  }
});

// -------------------- DOCS --------------------
app.post("/api/docs", async (req, res) => {
  try {
    const d = req.body || {};
    if (!d.title || !d.url)
      return res.status(400).json({ error: "title & url required" });

    const item = await Doc.create({
      id: "D-" + Date.now(),
      title: d.title,
      url: d.url,
      creatorId: d.creatorId || "",
    });

    res.json(item.toObject({ versionKey: false }));
  } catch (err) {
    res.status(500).json({ error: "Doc create failed", details: err.message });
  }
});

app.delete("/api/docs/:id", async (req, res) => {
  try {
    await Doc.deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: "Doc delete failed", details: err.message });
  }
});

// -------------------- MEETINGS --------------------
app.post("/api/meetings", async (req, res) => {
  try {
    const m = req.body || {};
    if (!m.title) return res.status(400).json({ error: "title required" });

    const item = await Meeting.create({
      id: "MT-" + Date.now(),
      title: m.title,
      date: m.date || "",
      notes: m.notes || "",
      creatorId: m.creatorId || "",
    });

    res.json(item.toObject({ versionKey: false }));
  } catch (err) {
    res
      .status(500)
      .json({ error: "Meeting create failed", details: err.message });
  }
});

app.delete("/api/meetings/:id", async (req, res) => {
  try {
    await Meeting.deleteOne({ id: req.params.id });
    res.json({ ok: true });
  } catch (err) {
    res
      .status(500)
      .json({ error: "Meeting delete failed", details: err.message });
  }
});

// -------------------- Start Server --------------------
const PORT = process.env.PORT || 5050;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});