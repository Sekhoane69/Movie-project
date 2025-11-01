// server.js
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');
require('dotenv').config();

// Initialize Firebase Admin
// Option 1: Using service account file (recommended for local development)
let credential;
try {
  const serviceAccount = require('./serviceAccountKey.json');
  credential = admin.credential.cert(serviceAccount);
} catch (error) {
  // Option 2: Using environment variables (recommended for production)
  console.log('Service account file not found, using environment variables');
  credential = admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  });
}

admin.initializeApp({
  credential: credential
});

const db = admin.firestore();
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Routes

// Get all reviews for a specific movie
app.get('/api/reviews/:movieId', async (req, res) => {
  try {
    const { movieId } = req.params;
    const reviewsRef = db.collection('reviews');
    const snapshot = await reviewsRef
      .where('movieId', '==', movieId)
      .orderBy('createdAt', 'desc')
      .get();

    const reviews = [];
    snapshot.forEach(doc => {
      const data = doc.data();
      reviews.push({ 
        id: doc.id, 
        ...data,
        createdAt: data.createdAt?.toDate?.()?.toISOString() || new Date().toISOString()
      });
    });

    console.log(`Found ${reviews.length} reviews for movie ${movieId}`);
    res.json(reviews);
  } catch (error) {
    console.error('Error fetching reviews:', error);
    // Return empty array instead of error object
    res.json([]);
  }
});

// Get all reviews by a specific user
app.get('/api/reviews/user/:username', async (req, res) => {
  try {
    const { username } = req.params;
    const reviewsRef = db.collection('reviews');
    const snapshot = await reviewsRef
      .where('username', '==', username)
      .orderBy('createdAt', 'desc')
      .get();

    const reviews = [];
    snapshot.forEach(doc => {
      reviews.push({ id: doc.id, ...doc.data() });
    });

    res.json(reviews);
  } catch (error) {
    console.error('Error fetching user reviews:', error);
    res.status(500).json({ error: 'Failed to fetch user reviews' });
  }
});

// Create a new review
app.post('/api/reviews', async (req, res) => {
  try {
    const { movieId, movieTitle, rating, review, username } = req.body;

    // Validation
    if (!movieId || !movieTitle || !rating || !review || !username) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }

    const reviewData = {
      movieId,
      movieTitle,
      rating: parseInt(rating),
      review,
      username,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };

    const docRef = await db.collection('reviews').add(reviewData);
    
    res.status(201).json({ 
      id: docRef.id, 
      ...reviewData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error creating review:', error);
    res.status(500).json({ error: 'Failed to create review' });
  }
});

// Update a review
app.put('/api/reviews/:reviewId', async (req, res) => {
  try {
    const { reviewId } = req.params;
    const { rating, review } = req.body;

    if (!rating || !review) {
      return res.status(400).json({ error: 'Rating and review are required' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }

    const reviewRef = db.collection('reviews').doc(reviewId);
    const doc = await reviewRef.get();

    if (!doc.exists) {
      return res.status(404).json({ error: 'Review not found' });
    }

    await reviewRef.update({
      rating: parseInt(rating),
      review,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    });

    const updatedDoc = await reviewRef.get();
    res.json({ id: reviewId, ...updatedDoc.data() });
  } catch (error) {
    console.error('Error updating review:', error);
    res.status(500).json({ error: 'Failed to update review' });
  }
});

// Delete a review
app.delete('/api/reviews/:reviewId', async (req, res) => {
  try {
    const { reviewId } = req.params;
    const reviewRef = db.collection('reviews').doc(reviewId);
    const doc = await reviewRef.get();

    if (!doc.exists) {
      return res.status(404).json({ error: 'Review not found' });
    }

    await reviewRef.delete();
    res.json({ message: 'Review deleted successfully', id: reviewId });
  } catch (error) {
    console.error('Error deleting review:', error);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

module.exports = app;