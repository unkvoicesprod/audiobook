const path = require("path");
const fs = require("fs");
const express = require("express");
const multer = require("multer");
const mongoose = require("mongoose");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "-");
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}-${safeName}`);
  }
});

const upload = multer({ storage });

app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "frontend")));
app.use("/uploads", express.static(uploadsDir));
app.get("/favicon.ico", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "frontend", "assets", "favicon.png"));
});

async function connectDb() {
  if (!MONGODB_URI) {
    console.warn("MONGODB_URI nao definido. Backend rodando sem MongoDB.");
    return;
  }
  try {
    await mongoose.connect(MONGODB_URI);
    console.log("MongoDB conectado");
  } catch (err) {
    console.error("Erro ao conectar no MongoDB:", err.message);
  }
}

app.get("/api/audiobooks", (req, res) => {
  const jsonPath = path.join(__dirname, "..", "frontend", "assets", "srcAudio.json");
  fs.readFile(jsonPath, "utf8", (err, data) => {
    if (err) return res.json([]);
    try {
      const parsed = JSON.parse(data);
      return res.json(Array.isArray(parsed) ? parsed : []);
    } catch (parseErr) {
      return res.json([]);
    }
  });
});

app.post("/api/upload", upload.single("audio"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Arquivo ausente" });
  const url = `/uploads/${req.file.filename}`;
  return res.json({
    filename: req.file.filename,
    originalname: req.file.originalname,
    url
  });
});

connectDb().finally(() => {
  app.listen(PORT, () => {
    console.log(`Backend rodando em http://localhost:${PORT}`);
  });
});
