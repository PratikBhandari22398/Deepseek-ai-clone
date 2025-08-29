const express = require("express");
const app = express();
require("dotenv").config();

const mongoose = require("mongoose");
const MongoStore = require("connect-mongo");
const session = require("express-session");
const path = require("path");
const User = require("./models/user");
const { requireLogin } = require("./Middleware");
const axios = require("axios");

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI;
const SESSION_SECRET = process.env.SESSION_SECRET;
const APP_DOMAIN = process.env.APP_DOMAIN;

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("✅ MongoDB connected");
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
  });
// Session store
const store = MongoStore.create({
  mongoUrl: MONGODB_URI,
  crypto: { secret: SESSION_SECRET },
  touchAfter: 24 * 3600,
});

async function searchDeepSeek(query) {
  try {
    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        model: "tngtech/deepseek-r1t2-chimera:free",
        messages: [
          { role: "system", content: "You are a helpful assistant." },
          { role: "user", content: query },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": APP_DOMAIN,
          "X-Title": "My App",
        },
        timeout: 20000,
      }
    );

    const content = response?.data?.choices?.[0]?.message?.content ?? "";
    return [{ title: "Response", description: content }];
  } catch (error) {
    console.error(
      "Error calling OpenRouter API:",
      error.response?.data || error.message
    );
    return [
      {
        title: "Error",
        description: "Failed to get response from AI provider.",
      },
    ];
  }
}
//
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true })); // <-- parse form data

app.use(
  session({
    secret: "mypasswd",
    resave: false,
    saveUninitialized: false,
    store: store,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }, // 1 day
  })
);

app.get("/", (req, res) => {
  res.render("home");
});

app.get("/deepsheek", requireLogin, (req, res) => {
  res.render("Ai", { results: [], query: "" });
});

app.post("/search", requireLogin, async (req, res) => {
  const { query } = req.body;
  const results = await searchDeepSeek(query);
  res.render("Ai", { results, query });
});

// Auth routes
app.get("/signup", (req, res) => {
  res.render("users/signup");
});

app.get("/login", (req, res) => {
  res.render("users/login");
});

app.post("/signup", async (req, res) => {
  const { username, email, password } = req.body;
  try {
    const user = new User({ username, email, password }); // Hash in prod
    await user.save();
    req.session.userId = user._id;
    res.redirect("/deepsheek");
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).send("Username or email already exists.");
    }
    res.status(500).send("Server error.");
  }
});

app.post("/login", async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await User.findOne({ username });
    if (!user || user.password !== password) {
      return res.status(400).send("Invalid username or password.");
    }
    req.session.userId = user._id;
    res.redirect("/deepsheek");
  } catch (err) {
    res.status(500).send("Server error.");
  }
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/login");
  });
});

app.get("/privacy-policy", (req, res) => {
  res.render("Privacy-Policy");
});

// at top of file
app.get("/User-Agreement", (req, res) => {
  res.render("User-Agreement");
});

app.listen(3000, () => console.log("🚀 Server running on port 3000"));
