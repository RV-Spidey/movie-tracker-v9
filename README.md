# Movie Tracker

A full-stack web application for discovering, tracking, and organizing your movie collection with streaming platform availability information.

![Movie Tracker](https://img.shields.io/badge/Node.js-20.x-green) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-blue) ![Express](https://img.shields.io/badge/Express-5.1.0-lightgrey)

## Table of Contents
- [Overview](#overview)
- [Technology Stack](#technology-stack)
- [Features](#features)
- [APIs Used](#apis-used)
- [Database Architecture](#database-architecture)
- [Frontend Architecture](#frontend-architecture)
- [Backend Architecture](#backend-architecture)
- [Authentication System](#authentication-system)
- [Setup & Installation](#setup--installation)
- [Environment Variables](#environment-variables)
- [API Endpoints](#api-endpoints)
- [Login Details](#login-details)

## Overview

Movie Tracker is a personal movie management web application that allows users to discover, track, and organize movies. The application integrates with The Movie Database (TMDB) API for movie data and uses PostgreSQL for persistent storage. Users can search for movies, maintain watchlists and watched lists, rate and review films, and manage their movie collections with secure user authentication.

## Technology Stack

### Frontend
- **Vanilla JavaScript (ES6+)** - No frameworks, pure JavaScript
- **HTML5** - Semantic markup
- **CSS3** - Custom properties and modern styling
- **Font Awesome 6.5.0** - Icon library
- **Google Fonts (Inter)** - Typography

### Backend
- **Node.js 20.x** - JavaScript runtime
- **Express.js 5.1.0** - Web framework
- **PostgreSQL** - Relational database
- **Passport.js** - Authentication middleware
- **Bcrypt 6.0.0** - Password hashing
- **Axios 1.12.0** - HTTP client for API requests

### Additional Libraries
- **express-session** - Session management
- **connect-pg-simple** - PostgreSQL session store
- **passport-local** - Local authentication strategy
- **memoizee** - Function memoization for API caching
- **dotenv** - Environment variable management
- **pg** - PostgreSQL client

## Features

### Core Features
- **Movie Search** - Search movies by title or genre using TMDB API
- **Watchlist Management** - Add movies to your watchlist
- **Watched List** - Track movies you've already seen
- **Movie Details** - View comprehensive movie information including:
  - Title, release date, genres, overview
  - Movie posters from TMDB CDN
  - TMDB ratings
  - Movie trailers (YouTube integration)
  - **Where to Watch** - Streaming platform availability (Netflix, Hulu, Amazon Prime, etc.)

### User Features
- **User Registration** - Create an account with email and password
- **User Login** - Secure authentication with session management
- **Personal Collections** - Each user has their own watchlist and watched list
- **Movie Ratings** - Rate movies on a scale of 1-10
- **Movie Reviews** - Write personal reviews for watched movies
- **Watch Count** - Track how many times you've watched a movie

### Content Safety
- **Adult Content Filtering** - Automatically filters out adult content
- **Sexual Content Keywords** - Filters movies based on specific keywords

## APIs Used

### 1. The Movie Database (TMDB) API

**Base URL:** `https://api.themoviedb.org/3`

**API Key Required:** Yes ([Get one here](https://www.themoviedb.org/settings/api))

#### Endpoints Used:

##### Movie Search
```javascript
GET /search/movie?api_key={API_KEY}&query={SEARCH_TERM}&include_adult=false
```
**Purpose:** Searches for movies by title or keywords  
**Returns:** Movie metadata including title, poster, release date, TMDB ID

**Implementation:**
```javascript
// server.js
async function searchMovies(req, res) {
    try {
        const query = req.query.q;
        const response = await axios.get(
            `https://api.themoviedb.org/3/search/movie`,
            {
                params: {
                    api_key: process.env.TMDB_API_KEY,
                    query: query,
                    include_adult: false
                }
            }
        );
        
        // Filter results for sexual content
        const filteredResults = [];
        for (const movie of response.data.results) {
            const hasSexualContent = await hasSexualContentKeywords(movie.id);
            if (!hasSexualContent) {
                filteredResults.push(movie);
            }
        }
        
        res.json(filteredResults);
    } catch (error) {
        console.error('TMDB Search API Error:', error);
        res.status(500).json({ error: 'An error occurred while searching for movies.' });
    }
}
```

##### Movie Details
```javascript
GET /movie/{TMDB_ID}?api_key={API_KEY}
```
**Purpose:** Fetches detailed information about a specific movie  
**Returns:** Genres, overview, budget, revenue, runtime, production companies, etc.

**Implementation:**
```javascript
async function getMovieDetails(req, res) {
    try {
        const tmdbId = req.params.tmdbId;
        
        const response = await axios.get(
            `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${process.env.TMDB_API_KEY}`
        );
        
        // Filter out adult content
        if (response.data.adult) {
            res.status(404).json({ error: 'Content not available' });
            return;
        }
        
        // Check for sexual content keywords
        const hasSexualContent = await hasSexualContentKeywords(tmdbId);
        if (hasSexualContent) {
            res.status(404).json({ error: 'Content not available' });
            return;
        }
        
        res.json(response.data);
    } catch (error) {
        console.error('TMDB API Error:', error);
        res.status(500).json({ error: 'An error occurred while fetching movie details.' });
    }
}
```

##### Watch Providers
```javascript
GET /movie/{TMDB_ID}/watch/providers?api_key={API_KEY}
```
**Purpose:** Returns streaming platform availability by region  
**Returns:** Where you can stream, rent, or buy the movie

**Implementation:**
```javascript
async function getWatchProviders(req, res) {
    try {
        const tmdbId = req.params.tmdbId;
        
        const response = await axios.get(
            `https://api.themoviedb.org/3/movie/${tmdbId}/watch/providers?api_key=${process.env.TMDB_API_KEY}`
        );
        
        res.json(response.data);
    } catch (error) {
        console.error('TMDB Watch Providers API Error:', error);
        res.status(500).json({ error: 'An error occurred while fetching watch providers.' });
    }
}
```

**Frontend Implementation:**
```javascript
async function loadWatchProviders(tmdbId) {
    const response = await fetch(`/api/movie/${tmdbId}/watch-providers`);
    const data = await response.json();
    
    const region = 'US';
    const providers = data.results?.[region];
    
    if (!providers) {
        // No providers available
        return;
    }
    
    // Display streaming platforms (flatrate)
    if (providers.flatrate) {
        // Show Netflix, Hulu, Amazon Prime, etc.
    }
    
    // Display rental options (rent)
    if (providers.rent) {
        // Show Apple TV, Google Play, etc.
    }
    
    // Display purchase options (buy)
    if (providers.buy) {
        // Show Amazon, Fandango, etc.
    }
}
```

##### Movie Keywords
```javascript
GET /movie/{TMDB_ID}/keywords?api_key={API_KEY}
```
**Purpose:** Retrieves keywords/tags associated with a movie  
**Use Case:** Used for content filtering

##### Movie Videos
```javascript
GET /movie/{TMDB_ID}/videos?api_key={API_KEY}
```
**Purpose:** Fetches trailers and video clips  
**Returns:** YouTube video keys for embedding

**Image CDN:**
```
https://image.tmdb.org/t/p/w500/{POSTER_PATH}
```

### 2. YouTube Data API v3

**Base URL:** `https://www.googleapis.com/youtube/v3`

**API Key Required:** Yes (Optional - fallback to TMDB videos)

#### Video Search
```javascript
GET /search?part=snippet&q={MOVIE_TITLE} trailer&type=video&maxResults=1&key={API_KEY}
```
**Purpose:** Searches for movie trailers on YouTube  
**Returns:** Video IDs for embedding

**Implementation:**
```javascript
async function searchYouTubeTrailers(req, res) {
    try {
        const movieTitle = req.params.movieTitle;
        
        const response = await axios.get('https://www.googleapis.com/youtube/v3/search', {
            params: {
                part: 'snippet',
                q: `${movieTitle} trailer`,
                type: 'video',
                maxResults: 1,
                key: process.env.YOUTUBE_API_KEY
            }
        });
        
        res.json(response.data);
    } catch (error) {
        console.error('YouTube API Error:', error);
        res.status(500).json({ error: 'Failed to fetch trailer from YouTube.' });
    }
}
```

## Database Architecture

### Database: PostgreSQL

PostgreSQL was chosen for its:
- ACID compliance for data integrity
- Robust JSON support for session storage
- Advanced indexing capabilities
- Strong authentication and authorization features
- Excellent performance for relational data

### Connection Configuration

```javascript
const { Pool } = require('pg');

const pool = new Pool(
    process.env.DATABASE_URL
        ? {
              // Production: Use DATABASE_URL connection string
              connectionString: process.env.DATABASE_URL,
              ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
          }
        : {
              // Development: Use individual environment variables
              host: process.env.DB_HOST || 'localhost',
              port: process.env.DB_PORT || 5432,
              user: process.env.DB_USER || 'postgres',
              password: process.env.DB_PASSWORD,
              database: process.env.DB_NAME || 'movie_tracker'
          }
);

// Test connection
pool.connect((err, client, release) => {
    if (err) {
        console.error('Error connecting to PostgreSQL database:', err.stack);
        return;
    }
    console.log('Connected to PostgreSQL database');
    release();
});
```

## Database Schema

### 1. Users Table

Stores user account information for authentication and profile management.

```sql
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    profile_image_url VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**Fields Explanation:**
- `id` - Auto-incrementing primary key
- `first_name` - User's first name
- `last_name` - User's last name
- `email` - Unique email address (used for login)
- `password_hash` - Bcrypt hashed password (never stores plain text)
- `profile_image_url` - Optional profile picture URL
- `created_at` - Account creation timestamp
- `updated_at` - Last profile update timestamp

**Setup Script (setup-users.js):**
```javascript
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

async function setupUserTables() {
    const client = await pool.connect();
    
    await client.query(`
        CREATE TABLE users (
            id SERIAL PRIMARY KEY,
            first_name VARCHAR(100) NOT NULL,
            last_name VARCHAR(100) NOT NULL,
            email VARCHAR(255) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            profile_image_url VARCHAR(500),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
    
    console.log('✅ Users table created successfully');
    client.release();
}

setupUserTables();
```

### 2. Movies Table

Stores user-specific movie data including which list the movie is in and user ratings.

```sql
CREATE TABLE movies (
    id SERIAL PRIMARY KEY,
    tmdb_id INTEGER NOT NULL,
    title VARCHAR(255) NOT NULL,
    director VARCHAR(255),
    actors TEXT,
    description TEXT,
    genre VARCHAR(255),
    list_name VARCHAR(20) NOT NULL CHECK (list_name IN ('watchlist', 'watched', 'favorites')),
    no_of_times_watched INTEGER DEFAULT 0,
    user_rating DECIMAL(3,1),
    user_review TEXT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tmdb_id, user_id, list_name)
);
```

**Fields Explanation:**
- `id` - Auto-incrementing primary key
- `tmdb_id` - Reference to TMDB movie ID
- `title` - Movie title
- `director` - Movie director name
- `actors` - Comma-separated actor names
- `description` - Movie plot/overview
- `genre` - Movie genre
- `list_name` - Which list the movie is in (watchlist, watched, or favorites)
- `no_of_times_watched` - Counter for rewatches
- `user_rating` - User's rating (1.0 to 10.0)
- `user_review` - User's written review
- `user_id` - Foreign key to users table
- `created_at` - When movie was added
- `updated_at` - Last modification timestamp

**Constraints:**
- Unique constraint on `(tmdb_id, user_id, list_name)` prevents duplicate entries
- Check constraint ensures `list_name` is valid
- Foreign key constraint with CASCADE delete removes user's movies when account is deleted

**Auto-Update Trigger:**
```sql
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_movies_updated_at 
BEFORE UPDATE ON movies 
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

**Setup Script (setup-db.js):**
```javascript
async function setupDatabase() {
    const client = await pool.connect();
    
    await client.query(`
        CREATE TABLE movies (
            id SERIAL PRIMARY KEY,
            tmdb_id INTEGER NOT NULL,
            title VARCHAR(255) NOT NULL,
            director VARCHAR(255),
            actors TEXT,
            description TEXT,
            genre VARCHAR(255),
            list_name VARCHAR(20) NOT NULL CHECK (list_name IN ('watchlist', 'watched', 'favorites')),
            no_of_times_watched INTEGER DEFAULT 0,
            user_rating DECIMAL(3,1),
            user_review TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tmdb_id, list_name)
        );
    `);
    
    // Create trigger for auto-update
    await client.query(`
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = CURRENT_TIMESTAMP;
            RETURN NEW;
        END;
        $$ language 'plpgsql';
    `);
    
    await client.query(`
        CREATE TRIGGER update_movies_updated_at 
        BEFORE UPDATE ON movies 
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);
    
    console.log('✅ Movies table and triggers created successfully');
    client.release();
}
```

### 3. Sessions Table

Stores user session data for authentication persistence.

```sql
CREATE TABLE sessions (
    sid VARCHAR NOT NULL COLLATE "default",
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
) WITH (OIDS=FALSE);

ALTER TABLE sessions ADD CONSTRAINT session_pkey PRIMARY KEY (sid) NOT DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX IDX_session_expire ON sessions (expire);
```

**Fields Explanation:**
- `sid` - Session ID (primary key)
- `sess` - Session data stored as JSON (includes user info, login time, etc.)
- `expire` - Session expiration timestamp

**Session Configuration:**
```javascript
const connectPg = require('connect-pg-simple');
const session = require('express-session');

const PgSession = connectPg(session);

app.use(session({
    store: new PgSession({
        pool: pool,
        tableName: 'sessions'
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    }
}));
```

## Frontend Architecture

### File Structure
```
public/
├── index.html       # Home page with movie search
├── film.html        # Movie details page
├── watchlist.html   # User's watchlist page
├── watched.html     # User's watched movies page
├── login.html       # Login page
├── register.html    # Registration page
├── app.js          # Main JavaScript file (1000+ lines)
└── styles.css      # Stylesheet
```

### Design Pattern

**Multi-Page Application (MPA)**
- Each page is a separate HTML file
- Client-side routing via URL parameters
- Shared JavaScript file (`app.js`) handles all functionality
- No build process required

### Key JavaScript Functions

#### Page Initialization
```javascript
// Global variables
let currentUser = null;
let cachedMovies = [];
const API_BASE = '';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

// Initialize based on current page
document.addEventListener('DOMContentLoaded', () => {
    checkAuthStatus();
    
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    switch (currentPage) {
        case 'index.html':
            initHomePage();
            break;
        case 'film.html':
            initFilmPage();
            break;
        case 'watchlist.html':
            initWatchlistPage();
            break;
        case 'watched.html':
            initWatchedPage();
            break;
    }
});
```

#### Movie Search with Debouncing
```javascript
let searchTimeout = null;

function setupMovieSearch() {
    const searchInput = $('#searchInput');
    
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        
        if (e.target.value.trim().length === 0) {
            clearSearchResults();
            return;
        }
        
        // Debounce: Wait 300ms after user stops typing
        searchTimeout = setTimeout(() => {
            searchMovies(e.target.value.trim());
        }, 300);
    });
}

async function searchMovies(query) {
    try {
        const response = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(query)}`);
        const movies = await response.json();
        
        displaySearchResults(movies);
    } catch (error) {
        console.error('Search error:', error);
    }
}
```

#### Movie Details Loading
```javascript
async function loadMovieDetails(tmdbId) {
    const movieDetails = $('#movieDetails');
    movieDetails.innerHTML = '<p>Loading movie details...</p>';
    
    try {
        // Check if user has this movie in their collection
        let userMovie = null;
        const dbResponse = await fetch(`${API_BASE}/api/movies`);
        if (dbResponse.ok) {
            const userMovies = await dbResponse.json();
            userMovie = userMovies.find(movie => movie.tmdb_id == tmdbId);
        }
        
        // Fetch movie details from TMDB
        const tmdbResponse = await fetch(`${API_BASE}/api/movie/${tmdbId}`);
        if (!tmdbResponse.ok) {
            throw new Error('Movie not found');
        }
        const tmdbMovie = await tmdbResponse.json();
        
        // Display movie details
        displayMovieDetails(tmdbMovie, userMovie);
        
        // Load trailer
        loadMovieTrailer(tmdbId, tmdbMovie);
        
        // Load watch providers (Where to Watch feature)
        loadWatchProviders(tmdbId);
        
    } catch (error) {
        console.error('Error loading movie details:', error);
        movieDetails.innerHTML = '<div class="empty-state">Error loading movie details.</div>';
    }
}
```

#### Where to Watch Feature
```javascript
async function loadWatchProviders(tmdbId) {
    const watchProvidersContainer = $('#watchProvidersContainer');
    const watchProvidersContent = $('#watchProvidersContent');
    
    try {
        const response = await fetch(`${API_BASE}/api/movie/${tmdbId}/watch-providers`);
        if (!response.ok) {
            throw new Error('Failed to load watch providers');
        }
        
        const data = await response.json();
        const region = 'US';
        const providers = data.results?.[region];
        
        if (!providers || (!providers.flatrate && !providers.rent && !providers.buy)) {
            watchProvidersContent.innerHTML = `
                <p>Streaming information not available for your region.</p>
            `;
            watchProvidersContainer.style.display = 'block';
            return;
        }
        
        let providersHTML = '';
        
        // Streaming platforms (Netflix, Hulu, etc.)
        if (providers.flatrate && providers.flatrate.length > 0) {
            providersHTML += `
                <div class="provider-category">
                    <h4>Stream</h4>
                    <div class="provider-list">
                        ${providers.flatrate.map(provider => `
                            <div class="provider-item">
                                <img src="https://image.tmdb.org/t/p/w500${provider.logo_path}" 
                                     alt="${provider.provider_name}">
                                <span>${provider.provider_name}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        // Rental options (Apple TV, Google Play, etc.)
        if (providers.rent && providers.rent.length > 0) {
            providersHTML += `
                <div class="provider-category">
                    <h4>Rent</h4>
                    <div class="provider-list">
                        ${providers.rent.map(provider => `
                            <div class="provider-item">
                                <img src="https://image.tmdb.org/t/p/w500${provider.logo_path}" 
                                     alt="${provider.provider_name}">
                                <span>${provider.provider_name}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        // Purchase options
        if (providers.buy && providers.buy.length > 0) {
            providersHTML += `
                <div class="provider-category">
                    <h4>Buy</h4>
                    <div class="provider-list">
                        ${providers.buy.map(provider => `
                            <div class="provider-item">
                                <img src="https://image.tmdb.org/t/p/w500${provider.logo_path}" 
                                     alt="${provider.provider_name}">
                                <span>${provider.provider_name}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        watchProvidersContent.innerHTML = providersHTML;
        watchProvidersContainer.style.display = 'block';
        
    } catch (error) {
        console.error('Error loading watch providers:', error);
    }
}
```

### DOM Utilities
```javascript
// Shorthand selectors
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

// Show/hide elements
const show = (element) => element?.classList.remove('hidden');
const hide = (element) => element?.classList.add('hidden');
```

## Backend Architecture

### Server Configuration

```javascript
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcrypt');
const { Pool } = require('pg');

const app = express();
const port = process.env.PORT || 5000;

// Trust proxy for Replit/Railway deployment
app.set('trust proxy', 1);

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Database connection pool
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Session configuration
const PgSession = require('connect-pg-simple')(session);
app.use(session({
    store: new PgSession({
        pool: pool,
        tableName: 'sessions'
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    }
}));

// Passport initialization
app.use(passport.initialize());
app.use(passport.session());

// Start server
app.listen(port, '0.0.0.0', () => {
    console.log(`Server is listening on port ${port}`);
});
```

### Content Filtering System

```javascript
// Sexual content keywords to filter
const SEXUAL_CONTENT_KEYWORDS = [
    'erotica', 'erotic thriller', 'pornography', 'pornographic film',
    'sexploitation', 'explicit sex', 'softcore', 'hardcore', 'XXX',
    'sexual intercourse', 'graphic sex'
];

let sexualKeywordIds = new Set();
const movieKeywordCache = new Map();

// Initialize keyword IDs on server startup
async function initializeSexualKeywords() {
    console.log('Initializing sexual content keyword filters...');
    
    for (const keyword of SEXUAL_CONTENT_KEYWORDS) {
        try {
            const response = await axios.get(
                `https://api.themoviedb.org/3/search/keyword`,
                {
                    params: {
                        api_key: process.env.TMDB_API_KEY,
                        query: keyword
                    }
                }
            );
            
            if (response.data.results.length > 0) {
                const keywordId = response.data.results[0].id;
                sexualKeywordIds.add(keywordId);
                console.log(`Found keyword ID ${keywordId} for "${keyword}"`);
            }
        } catch (error) {
            console.error(`Failed to lookup keyword "${keyword}":`, error.message);
        }
    }
    
    console.log(`Initialized ${sexualKeywordIds.size} sexual content keyword filters`);
}

// Check if movie has sexual content
async function hasSexualContentKeywords(tmdbId) {
    const cacheKey = `movie_${tmdbId}`;
    
    // Check cache first
    if (movieKeywordCache.has(cacheKey)) {
        return movieKeywordCache.get(cacheKey);
    }
    
    try {
        const response = await axios.get(
            `https://api.themoviedb.org/3/movie/${tmdbId}/keywords?api_key=${process.env.TMDB_API_KEY}`
        );
        
        const hasContent = response.data.keywords.some(kw => sexualKeywordIds.has(kw.id));
        
        // Cache result
        movieKeywordCache.set(cacheKey, hasContent);
        
        return hasContent;
    } catch (error) {
        console.error(`Error checking keywords for movie ${tmdbId}:`, error.message);
        return false;
    }
}

// Initialize keywords before starting server
initializeSexualKeywords().then(() => {
    app.listen(port, '0.0.0.0', () => {
        console.log(`Server is listening on port ${port}`);
    });
});
```

## Authentication System

### Passport.js Configuration

```javascript
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const bcrypt = require('bcrypt');

// Configure Local Strategy
passport.use(new LocalStrategy(
    {
        usernameField: 'email',
        passwordField: 'password'
    },
    async (email, password, done) => {
        try {
            // Find user by email
            const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
            
            if (result.rows.length === 0) {
                return done(null, false, { message: 'Invalid email or password' });
            }
            
            const user = result.rows[0];
            
            // Compare passwords
            const isValidPassword = await bcrypt.compare(password, user.password_hash);
            
            if (!isValidPassword) {
                return done(null, false, { message: 'Invalid email or password' });
            }
            
            return done(null, user);
        } catch (error) {
            return done(error);
        }
    }
));

// Serialize user for session
passport.serializeUser((user, done) => {
    done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser(async (id, done) => {
    try {
        const result = await pool.query(
            'SELECT id, first_name, last_name, email, profile_image_url FROM users WHERE id = $1',
            [id]
        );
        done(null, result.rows[0]);
    } catch (error) {
        done(error);
    }
});
```

### Registration Endpoint

```javascript
app.post('/api/auth/register', async (req, res) => {
    try {
        const { firstName, lastName, email, password } = req.body;
        
        // Validate input
        if (!firstName || !lastName || !email || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }
        
        // Check if user already exists
        const existingUser = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (existingUser.rows.length > 0) {
            return res.status(400).json({ error: 'Email already registered' });
        }
        
        // Hash password
        const saltRounds = 10;
        const passwordHash = await bcrypt.hash(password, saltRounds);
        
        // Insert user
        const result = await pool.query(
            'INSERT INTO users (first_name, last_name, email, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, first_name, last_name, email',
            [firstName, lastName, email, passwordHash]
        );
        
        const newUser = result.rows[0];
        
        // Auto-login after registration
        req.login(newUser, (err) => {
            if (err) {
                return res.status(500).json({ error: 'Login failed after registration' });
            }
            res.json({ 
                message: 'Registration successful!',
                user: {
                    id: newUser.id,
                    first_name: newUser.first_name,
                    last_name: newUser.last_name,
                    email: newUser.email
                }
            });
        });
        
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Registration failed' });
    }
});
```

### Login Endpoint

```javascript
app.post('/api/auth/login', (req, res, next) => {
    passport.authenticate('local', (err, user, info) => {
        if (err) {
            return res.status(500).json({ error: 'Authentication error' });
        }
        
        if (!user) {
            return res.status(401).json({ error: info.message || 'Invalid credentials' });
        }
        
        req.login(user, (err) => {
            if (err) {
                return res.status(500).json({ error: 'Login failed' });
            }
            
            res.json({
                message: 'Login successful!',
                user: {
                    id: user.id,
                    first_name: user.first_name,
                    last_name: user.last_name,
                    email: user.email
                }
            });
        });
    })(req, res, next);
});
```

### Authentication Middleware

```javascript
function isAuthenticated(req, res, next) {
    if (req.isAuthenticated()) {
        return next();
    }
    res.status(401).json({ error: 'Unauthorized' });
}

// Example protected route
app.get('/api/movies', isAuthenticated, async (req, res) => {
    try {
        const userId = req.user.id;
        const result = await pool.query('SELECT * FROM movies WHERE user_id = $1', [userId]);
        res.json(result.rows);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});
```

## Setup & Installation

### Prerequisites
- Node.js 20.x or higher
- PostgreSQL database
- TMDB API Key ([Get one here](https://www.themoviedb.org/settings/api))
- YouTube Data API Key (Optional - [Get one here](https://console.cloud.google.com/apis/credentials))

### Installation Steps

1. **Clone the repository**
```bash
git clone <repository-url>
cd movie-tracker
```

2. **Install dependencies**
```bash
npm install
```

3. **Set up environment variables**

Create a `.env` file in the root directory:
```env
# Database Configuration
DATABASE_URL=postgresql://user:password@host:port/database

# Session Secret (generate with: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))")
SESSION_SECRET=your_very_long_random_secret_key_here

# API Keys
TMDB_API_KEY=your_tmdb_api_key_here
YOUTUBE_API_KEY=your_youtube_api_key_here

# Environment
NODE_ENV=development
PORT=5000
```

4. **Initialize the database**
```bash
# Create users and sessions tables
node setup-users.js

# Create movies table
node setup-db.js

# Test connection
node test-db.js
```

5. **Start the server**
```bash
npm start
```

The application will be available at `http://localhost:5000`

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `SESSION_SECRET` | Yes | Secret key for session encryption (32+ characters) |
| `TMDB_API_KEY` | Yes | The Movie Database API key |
| `YOUTUBE_API_KEY` | No | YouTube Data API v3 key (optional) |
| `NODE_ENV` | No | Environment (development/production) |
| `PORT` | No | Server port (default: 5000) |

## API Endpoints

### Authentication Endpoints

| Method | Endpoint | Auth Required | Description |
|--------|----------|---------------|-------------|
| POST | `/api/auth/register` | No | Register new user |
| POST | `/api/auth/login` | No | Login user |
| POST | `/api/auth/logout` | Yes | Logout user |
| GET | `/api/auth/user` | Yes | Get current user info |

### Movie Endpoints

| Method | Endpoint | Auth Required | Description |
|--------|----------|---------------|-------------|
| GET | `/api/search?q={query}` | No | Search movies by title |
| GET | `/api/movie/:tmdbId` | No | Get movie details |
| GET | `/api/movie/:tmdbId/videos` | No | Get movie trailers |
| GET | `/api/movie/:tmdbId/watch-providers` | No | Get streaming platforms |
| GET | `/api/youtube/search/:movieTitle` | No | Search YouTube for trailers |

### User Collection Endpoints

| Method | Endpoint | Auth Required | Description |
|--------|----------|---------------|-------------|
| GET | `/api/movies` | Yes | Get all user's movies |
| POST | `/api/movies` | Yes | Add movie to collection |
| PUT | `/api/movies/:id` | Yes | Update movie (move between lists) |
| DELETE | `/api/movies/:id` | Yes | Remove movie from collection |
| POST | `/api/movies/:id/rating` | Yes | Add/update movie rating |
| DELETE | `/api/movies/clear/:listName` | Yes | Clear entire list |

## Login Details

### Creating an Account

1. Navigate to the **Register** page
2. Fill in the registration form:
   - **First Name**: Your first name
   - **Last Name**: Your last name
   - **Email**: Your email address (used for login)
   - **Password**: Choose a secure password
3. Click **Register**
4. You'll be automatically logged in after successful registration

### Logging In

1. Navigate to the **Login** page
2. Enter your credentials:
   - **Email**: The email you registered with
   - **Password**: Your password
3. Click **Login**
4. Session will persist for 30 days

### Password Security

- All passwords are hashed using **bcrypt** with 10 salt rounds
- Passwords are **never** stored in plain text
- Password hashes are stored in the `users.password_hash` column
- Even database administrators cannot see your password

**Example Password Hashing:**
```javascript
const saltRounds = 10;
const plainTextPassword = 'myPassword123';
const hashedPassword = await bcrypt.hash(plainTextPassword, saltRounds);
// Result: $2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
```

## Project Structure

```
movie-tracker/
├── public/                 # Frontend files (served statically)
│   ├── index.html         # Home/search page
│   ├── film.html          # Movie details page
│   ├── watchlist.html     # User's watchlist
│   ├── watched.html       # User's watched list
│   ├── login.html         # Login page
│   ├── register.html      # Registration page
│   ├── app.js            # Frontend JavaScript (1000+ lines)
│   └── styles.css        # CSS styles
├── server.js             # Express server & API routes (786 lines)
├── setup-db.js          # Database initialization for movies table
├── setup-users.js       # User tables setup script
├── test-db.js           # Database connection test
├── package.json         # Dependencies and scripts
├── .env                 # Environment variables (not in git)
├── .gitignore          # Git ignore file
├── replit.md           # Replit-specific documentation
├── railway.json        # Railway deployment configuration
└── README.md           # This file
```

## Deployment

### Replit Deployment

The application is configured for Replit with:
- **Deployment Target**: Autoscale
- **Port**: 5000 (bound to 0.0.0.0)
- **Start Command**: `npm start`
- **Database**: PostgreSQL (automatically provisioned)

### Railway Deployment

Compatible with Railway platform:
- **Builder**: Nixpacks
- **Start Command**: `npm start`
- **DATABASE_URL**: Automatically provisioned

## License

ISC License

## Credits

- Movie data provided by [The Movie Database (TMDB)](https://www.themoviedb.org/)
- Trailer videos from [YouTube](https://www.youtube.com/)
- Streaming availability data from [JustWatch](https://www.justwatch.com/)

---

**Built with ❤️ using Node.js, Express, PostgreSQL, and TMDB API**
