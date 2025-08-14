const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const cors = require('cors');
const mongoose = require('mongoose');

const app = express();
const PORT = 3000;
const USE_FILE_STORAGE = true; // Toggle for file storage
const USE_MONGODB_STORAGE = true; // Toggle for MongoDB storage
const STORAGE_FILE = path.join(__dirname, 'results.json');

// MongoDB setup
if (USE_MONGODB_STORAGE) {
  mongoose.connect('mongodb://localhost:27017/healthcheck', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });
  const db = mongoose.connection;
  db.on('error', console.error.bind(console, 'MongoDB connection error:'));
}

const resultSchema = new mongoose.Schema({
  answers: Object,
  date: String,
});
const Result = USE_MONGODB_STORAGE ? mongoose.model('Result', resultSchema) : null;

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage
let results = [];

// Load existing results from file if using file storage
async function loadResults() {
  if (USE_FILE_STORAGE) {
    try {
      const data = await fs.readFile(STORAGE_FILE, 'utf8');
      results = JSON.parse(data);
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('Error loading results:', err);
      results = [];
    }
  }
}

// Save results to file if using file storage
async function saveResults() {
  if (USE_FILE_STORAGE) {
    try {
      await fs.writeFile(STORAGE_FILE, JSON.stringify(results, null, 2));
    } catch (err) {
      console.error('Error saving results:', err);
    }
  }
}

// API endpoint to submit results
app.post('/api/submit', async (req, res) => {
  try {
    const { answers, date } = req.body;
    if (!answers || !date) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const result = { id: results.length + 1, answers, date };

    // Save to in-memory and file
    if (USE_FILE_STORAGE) {
      results.push(result);
      await saveResults();
    }

    // Save to MongoDB
    if (USE_MONGODB_STORAGE && Result) {
      const mongoResult = new Result({ answers, date });
      await mongoResult.save();
    }

    res.status(200).json({ message: 'Results saved successfully' });
  } catch (err) {
    console.error('Error processing submission:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// API endpoint to retrieve all results
app.get('/api/results', async (req, res) => {
  let allResults = [];
  // Load from file
  if (USE_FILE_STORAGE) {
    await loadResults();
    allResults = allResults.concat(results);
  }
  // Load from MongoDB
  if (USE_MONGODB_STORAGE && Result) {
    try {
      const mongoResults = await Result.find();
      allResults = allResults.concat(mongoResults.map(r => ({
        id: r._id,
        answers: r.answers,
        date: r.date,
      })));
    } catch (err) {
      console.error('Error loading MongoDB results:', err);
    }
  }
  res.status(200).json(allResults);
});

// Serve the frontend
app.use(express.static(__dirname));

// Start the server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  loadResults();
});