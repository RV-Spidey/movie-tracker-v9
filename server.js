require('dotenv').config();
const axios = require('axios');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const session = require('express-session');
const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const connectPg = require('connect-pg-simple');

// Cache for keyword IDs and movie keyword checks
const keywordCache = new Map();
const movieKeywordCache = new Map();

// Sexual content keywords to filter out
const SEXUAL_CONTENT_KEYWORDS = [
    'erotica',
    'erotic thriller', 
    'pornography',
    'pornographic film',
    'sexploitation',
    'explicit sex',
    'softcore',
    'hardcore',
    'XXX',
    'sexual intercourse',
    'graphic sex'
];

let sexualKeywordIds = new Set();

const express = require('express');
const app = express();
const port = process.env.PORT || 5000;

// Trust proxy for secure cookies in production
app.set('trust proxy', 1);

app.use(express.json());
app.use(express.static('public'));
app.use('/attached_assets', express.static('attached_assets'));

//Database connection (moved before session configuration)
// Railway provides DATABASE_URL, but we'll also support individual variables for local development
const pool = new Pool(
    process.env.DATABASE_URL
        ? {
              connectionString: process.env.DATABASE_URL,
              ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
          }
        : {
              host: process.env.DB_HOST || 'localhost',
              port: process.env.DB_PORT || 5432,
              user: process.env.DB_USER || 'postgres',
              password: process.env.DB_PASSWORD,
              database: process.env.DB_NAME || 'movie_tracker'
          }
);

// Test database connection
pool.connect((err, client, release) => {
    if (err) {
        console.error('Error connecting to PostgreSQL database:', err.stack);
        return;
    }
    console.log('Connected to PostgreSQL database');
    release();
});

// Session configuration (after pool initialization)
const PgSession = connectPg(session);
app.use(session({
    store: new PgSession({
        pool: pool,
        tableName: 'sessions'
    }),
    secret: process.env.SESSION_SECRET || (() => { throw new Error('SESSION_SECRET environment variable is required'); })(),
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    }
}));

// Passport configuration
app.use(passport.initialize());
app.use(passport.session());

// Local strategy for username/password authentication
passport.use(new LocalStrategy(
    {
        usernameField: 'email',
        passwordField: 'password'
    },
    async (email, password, done) => {
        try {
            const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
            
            if (result.rows.length === 0) {
                return done(null, false, { message: 'Invalid email or password' });
            }
            
            const user = result.rows[0];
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

passport.serializeUser((user, done) => {
    done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
    try {
        const result = await pool.query('SELECT id, first_name, last_name, email, profile_image_url FROM users WHERE id = $1', [id]);
        done(null, result.rows[0]);
    } catch (error) {
        done(error);
    }
});

// Authentication middleware
const isAuthenticated = (req, res, next) => {
    if (req.isAuthenticated()) {
        return next();
    }
    res.status(401).json({ message: 'Authentication required' });
};

// Database connection moved above

// Initialize sexual content keyword IDs at startup
/**
 * Initializes the sexual content keyword filters by fetching keyword IDs from TMDB.
 */
async function initializeSexualKeywords() {
    try {
        console.log('Initializing sexual content keyword filters...');
        for (const keyword of SEXUAL_CONTENT_KEYWORDS) {
            try {
                const keywordId = await getKeywordIdFromTMDB(keyword);
                if (keywordId) {
                    sexualKeywordIds.add(keywordId);
                    console.log(`Found keyword ID ${keywordId} for "${keyword}"`);
                }
            } catch (error) {
                console.log(`Could not resolve keyword "${keyword}": ${error.message}`);
            }
        }
        console.log(`Initialized ${sexualKeywordIds.size} sexual content keyword filters`);
    } catch (error) {
        console.error('Error initializing sexual keywords:', error);
    }
}

/**
 * Retrieves the keyword ID from TMDB for a given keyword.
 * @param {string} keyword - The keyword to search for.
 * @returns {Promise<number|null>} - The keyword ID if found, null otherwise.
 * @throws {Error} - If there is an error fetching the keyword ID.
 */
async function getKeywordIdFromTMDB(keyword) {
    try {
        const response = await axios.get(
            `https://api.themoviedb.org/3/search/keyword?api_key=${process.env.TMDB_API_KEY}&query=${encodeURIComponent(keyword)}`,
            { timeout: 5000 }
        );

        const exactMatch = response.data.results.find(k => k.name.toLowerCase() === keyword.toLowerCase());
        if (exactMatch) {
            return exactMatch.id;
        }
        return null;
    } catch (error) {
        console.error(`Error fetching keyword ID for "${keyword}":`, error);
        throw error;
    }
}

/**
 * Checks if a movie has sexual content keywords.
 * @param {number} tmdbId - The TMDB ID of the movie.
 * @returns {Promise<boolean>} - True if the movie has sexual content keywords, false otherwise.
 */
async function hasSexualContentKeywords(tmdbId) {
    const cacheKey = `movie_${tmdbId}`;

    if (movieKeywordCache.has(cacheKey)) {
        return movieKeywordCache.get(cacheKey);
    }

    try {
        const response = await getMovieKeywordsFromTMDB(tmdbId);
        const movieKeywordIds = response.data.keywords.map(k => k.id);
        const hasSexualContent = movieKeywordIds.some(id => sexualKeywordIds.has(id));

        movieKeywordCache.set(cacheKey, hasSexualContent);
        setTimeout(() => movieKeywordCache.delete(cacheKey), 24 * 60 * 60 * 1000);

        return hasSexualContent;
    } catch (error) {
        console.log(`Could not get keywords for movie ${tmdbId}, allowing by default`);
        return false;
    }
}

/**
 * Fetches movie keywords from TMDB.
 * @param {number} tmdbId - The TMDB ID of the movie.
 * @returns {Promise<any>} - The response from TMDB.
 * @throws {Error} - If there is an error fetching the keywords.
 */
async function getMovieKeywordsFromTMDB(tmdbId) {
    try {
        const response = await axios.get(
            `https://api.themoviedb.org/3/movie/${tmdbId}/keywords?api_key=${process.env.TMDB_API_KEY}`,
            { timeout: 5000 }
        );
        return response;
    } catch (error) {
        console.error(`Error fetching keywords for movie ${tmdbId}:`, error);
        throw error;
    }
}

//Authentication routes

// Register endpoint
app.post('/api/auth/register', async (req, res) => {
    await registerUser(req, res);
});

async function registerUser(req, res) {
    try {
        const { firstName, lastName, email, password } = req.body;

        // Validate input
        if (!firstName || !lastName || !email || !password) {
            return res.status(400).json({ message: 'All fields are required' });
        }

        if (password.length < 8) {
            return res.status(400).json({ message: 'Password must be at least 8 characters long' });
        }

        // Check if user already exists
        const existingUser = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (existingUser.rows.length > 0) {
            return res.status(400).json({ message: 'User with this email already exists' });
        }

        // Hash password
        const saltRounds = 10;
        const passwordHash = await bcrypt.hash(password, saltRounds);

        // Create user
        const result = await pool.query(
            'INSERT INTO users (first_name, last_name, email, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, first_name, last_name, email',
            [firstName, lastName, email, passwordHash]
        );

        res.status(201).json({
            message: 'User created successfully',
            user: result.rows[0]
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
}

// Login endpoint
app.post('/api/auth/login', (req, res, next) => {
    loginUser(req, res, next);
});

function loginUser(req, res, next) {
    passport.authenticate('local', (err, user, info) => {
        if (err) {
            return res.status(500).json({ message: 'Internal server error' });
        }

        if (!user) {
            return res.status(401).json({ message: info.message || 'Invalid credentials' });
        }

        req.logIn(user, (err) => {
            if (err) {
                return res.status(500).json({ message: 'Login failed' });
            }

            res.json({
                message: 'Login successful',
                user: {
                    id: user.id,
                    firstName: user.first_name,
                    lastName: user.last_name,
                    email: user.email
                }
            });
        });
    })(req, res, next);
}

// Logout endpoint
app.post('/api/auth/logout', (req, res) => {
    logoutUser(req, res);
});

function logoutUser(req, res) {
    req.logout((err) => {
        if (err) {
            return res.status(500).json({ message: 'Logout failed' });
        }
        req.session.destroy((err) => {
            if (err) {
                return res.status(500).json({ message: 'Session destroy failed' });
            }
            res.clearCookie('connect.sid');
            res.json({ message: 'Logout successful' });
        });
    });
}

// Get current user endpoint
app.get('/api/auth/user', isAuthenticated, (req, res) => {
    getCurrentUser(req, res);
});

function getCurrentUser(req, res) {
    res.json({
        id: req.user.id,
        firstName: req.user.first_name,
        lastName: req.user.last_name,
        email: req.user.email,
        profileImageUrl: req.user.profile_image_url
    });
}

//the api endpoints

// Step 1: Create the API Search Endpoint
// This endpoint will handle requests from your frontend to search the TMDB API.
app.get('/api/search', async (req, res) => {
    await searchMovies(req, res);
});

async function searchMovies(req, res) {
    try {
        const query = req.query.q; // Get the search query from the URL

        // Check if keyword filtering is ready
        if (sexualKeywordIds.size === 0) {
            return res.status(503).json({ error: 'Content filtering is initializing, please try again shortly' });
        }

        const response = await axios.get(
            `https://api.themoviedb.org/3/search/movie?api_key=${process.env.TMDB_API_KEY}&query=${encodeURIComponent(query)}&include_adult=false`
        );

        // Filter out adult content
        let filteredResults = response.data.results.filter(movie => !movie.adult);

        // Additional filtering: check for sexual content keywords
        const keywordPromises = filteredResults.map(async (movie) => {
            try {
                const hasSexualContent = await hasSexualContentKeywords(movie.id);
                return hasSexualContent ? null : movie; // Remove if has sexual content
            } catch (error) {
                console.log(`Could not check keywords for movie ${movie.id}, including by default`);
                return movie; // Include movie if we can't check keywords
            }
        });

        // Wait for all keyword checks to complete and filter out nulls
        const keywordResults = await Promise.all(keywordPromises);
        filteredResults = keywordResults.filter(movie => movie !== null);

        res.json(filteredResults); // Send the filtered search results back as JSON
    } catch (error) {
        console.error('TMDB API Error:', error);
        res.status(500).json({ error: 'An error occurred while fetching data from the movie database.' });
    }
}

// Get movie details by TMDB ID
app.get('/api/movie/:tmdbId', async (req, res) => {
    await getMovieDetails(req, res);
});

// Get movie videos/trailers by TMDB ID
app.get('/api/movie/:tmdbId/videos', async (req, res) => {
    await getMovieVideos(req, res);
});

// Get movie trailers from YouTube API
app.get('/api/youtube/search/:movieTitle', async (req, res) => {
    await searchYouTubeTrailers(req, res);
});

// Get watch providers for a movie
app.get('/api/movie/:tmdbId/watch-providers', async (req, res) => {
    await getWatchProviders(req, res);
});

async function getMovieDetails(req, res) {
    try {
        const tmdbId = req.params.tmdbId;

        // Check if keyword filtering is ready
        if (sexualKeywordIds.size === 0) {
            return res.status(503).json({ error: 'Content filtering is initializing, please try again shortly' });
        }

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

        res.json(response.data); // Send the movie details back as JSON
    } catch (error) {
        console.error('TMDB API Error:', error);
        if (error.response && error.response.status === 404) {
            res.status(404).json({ error: 'Movie not found' });
        } else {
            res.status(500).json({ error: 'An error occurred while fetching movie details.' });
        }
    }
}

async function getMovieVideos(req, res) {
    try {
        const tmdbId = req.params.tmdbId;

        // Check if keyword filtering is ready
        if (sexualKeywordIds.size === 0) {
            return res.status(503).json({ error: 'Content filtering is initializing, please try again shortly' });
        }

        const response = await axios.get(
            `https://api.themoviedb.org/3/movie/${tmdbId}/videos?api_key=${process.env.TMDB_API_KEY}`
        );

        // Filter for YouTube videos, but be more inclusive with types
        const trailers = response.data.results.filter(video => 
            video.site === 'YouTube' && 
            (video.type === 'Trailer')
        );

        // Log all available videos for debugging
        console.log(`Found ${response.data.results.length} total videos for movie ${tmdbId}`);
        console.log('All videos:', response.data.results.map(v => ({ type: v.type, site: v.site, name: v.name })));
        console.log(`Filtered to ${trailers.length} YouTube trailers/clips`);

        // Sort by type priority, then official status, then size/quality
        const sortedTrailers = trailers.sort((a, b) => {
            // First prioritize by video type
            const typeOrder = { 'Trailer': 5, 'Teaser': 4, 'Clip': 3, 'Featurette': 2, 'Behind the Scenes': 1 };
            const aTypeScore = typeOrder[a.type] || 0;
            const bTypeScore = typeOrder[b.type] || 0;
            
            if (aTypeScore !== bTypeScore) return bTypeScore - aTypeScore;
            
            // Then prioritize official videos
            if (a.official && !b.official) return -1;
            if (!a.official && b.official) return 1;
            
            // Then prioritize by size (1080, 720, 480, etc.)
            const sizeOrder = { '1080': 4, '720': 3, '480': 2, '360': 1 };
            const aSize = sizeOrder[a.size] || 0;
            const bSize = sizeOrder[b.size] || 0;
            
            return bSize - aSize;
        });

        res.json({
            results: sortedTrailers,
            total_results: sortedTrailers.length
        });
    } catch (error) {
        console.error('TMDB Videos API Error:', error);
        if (error.response && error.response.status === 404) {
            res.status(404).json({ error: 'Movie not found' });
        } else {
            res.status(500).json({ error: 'An error occurred while fetching movie videos.' });
        }
    }
}

// YouTube Data API search function for movie trailers
// YouTube Data API search function for movie trailers — Tag- and viewCount-aware version
// Tag-tolerant, viewCount-prioritized YouTube search (never uses year)
// YouTube Data API search function for movie trailers — Tag- and viewCount-aware version
// Relevance-first, fuzzy token match, then pick highest-viewed match
async function searchYouTubeTrailers(req, res) {
    try {
        const movieTitle = decodeURIComponent(req.params.movieTitle || '').trim();
        if (!movieTitle) {
            return res.status(400).json({ error: 'Movie title required' });
        }

        if (!process.env.YOUTUBE_API_KEY) {
            console.log('YouTube API key not configured');
            return res.status(503).json({ error: 'YouTube API not configured' });
        }

        // Build a simple search query without year
        const searchQuery = `${movieTitle} trailer`;
        console.log(`Searching YouTube for: "${searchQuery}" (order=relevance, then sort by viewCount)`);

        // Tokenize the movie title
        const titleTokens = (movieTitle.toLowerCase().match(/\w+/g) || []).filter(Boolean);

        // 1) search.list ordered by relevance (to surface close spelling matches)
        const searchResp = await axios.get('https://www.googleapis.com/youtube/v3/search', {
            params: {
                key: process.env.YOUTUBE_API_KEY,
                q: searchQuery,
                part: 'snippet',
                type: 'video',
                maxResults: 25,
                order: 'relevance',      // <-- use relevance first
                videoEmbeddable: 'true',
                safeSearch: 'strict'
            },
            timeout: 8000
        });

        const videoIds = searchResp.data.items.map(i => i.id.videoId).filter(Boolean);
        if (videoIds.length === 0) {
            return res.json({ results: [], total_results: 0, source: 'youtube' });
        }

        // 2) videos.list to get tags & view counts
        const videosResp = await axios.get('https://www.googleapis.com/youtube/v3/videos', {
            params: {
                key: process.env.YOUTUBE_API_KEY,
                id: videoIds.join(','),
                part: 'snippet,statistics',
                maxResults: 25
            },
            timeout: 8000
        });

        const enriched = videosResp.data.items.map(v => ({
            id: v.id,
            title: (v.snippet?.title || '').toLowerCase(),
            rawTitle: v.snippet?.title || '',
            channelTitle: (v.snippet?.channelTitle || '').toLowerCase(),
            description: (v.snippet?.description || '').toLowerCase(),
            tags: (v.snippet?.tags || []).map(t => t.toLowerCase()),
            publishedAt: v.snippet?.publishedAt,
            viewCount: Number(v.statistics?.viewCount || 0),
            raw: v
        }));

        // fuzzy token matcher: returns true if >= threshold tokens match (in title or tags)
        function fuzzyMatchTokens(item, tokens, threshold = 0.7) {
            if (!tokens.length) return false;
            let matched = 0;
            const lcTitle = item.title;
            const lcTags = item.tags || [];
            for (const tok of tokens) {
                if (lcTitle.includes(tok)) {
                    matched++;
                    continue;
                }
                if (lcTags.some(t => t.includes(tok))) {
                    matched++;
                }
            }
            return (matched / tokens.length) >= threshold;
        }

        // prefer items that match tokens and mention "trailer" in title
        const strongMatches = enriched.filter(v => fuzzyMatchTokens(v, titleTokens) && v.title.includes('trailer'));

        // if no strong matches, allow fuzzy matches without mandatory 'trailer' but prefer those with 'trailer'
        let candidates = strongMatches.length > 0 ? strongMatches : enriched.filter(v => fuzzyMatchTokens(v, titleTokens));

        // if still no candidates, fallback to any items that have 'trailer' in title (from the relevance pool)
        if (candidates.length === 0) {
            candidates = enriched.filter(v => v.title.includes('trailer'));
        }

        // final fallback: everything (so we always return something)
        if (candidates.length === 0) {
            candidates = enriched;
        }

        // Sort candidates by viewCount descending (so most-viewed wins)
        candidates.sort((a, b) => b.viewCount - a.viewCount);

        // Format top result (you can return top N if you want)
        const chosen = candidates[0];
        const formatted = {
            key: chosen.id,
            name: chosen.rawTitle,
            site: 'YouTube',
            type: 'Trailer',
            official: false, // keep earlier scoring if you want to mark official
            published_at: chosen.publishedAt,
            id: chosen.id,
            view_count: chosen.viewCount,
            tags: chosen.tags
        };

        return res.json({
            results: [formatted],
            total_results: 1,
            source: 'youtube'
        });

    } catch (error) {
        console.error('YouTube API Error:', error?.response?.data || error.message || error);
        if (error.response?.status === 403) {
            res.status(403).json({ error: 'YouTube API quota exceeded or invalid key' });
        } else if (error.response?.status === 400) {
            res.status(400).json({ error: 'Invalid search parameters' });
        } else {
            res.status(500).json({ error: 'An error occurred while searching YouTube.' });
        }
    }
}

// Get watch providers for a movie (streaming platforms)
async function getWatchProviders(req, res) {
    try {
        const tmdbId = req.params.tmdbId;
        
        const response = await axios.get(
            `https://api.themoviedb.org/3/movie/${tmdbId}/watch/providers?api_key=${process.env.TMDB_API_KEY}`
        );
        
        res.json(response.data);
    } catch (error) {
        console.error('TMDB Watch Providers API Error:', error);
        if (error.response && error.response.status === 404) {
            res.status(404).json({ error: 'Watch providers not found' });
        } else {
            res.status(500).json({ error: 'An error occurred while fetching watch providers.' });
        }
    }
}

// Step 2: Create the Get Movies Endpoint
// This endpoint fetches all the movies from your personal PostgreSQL database.
app.get('/api/movies', isAuthenticated, async (req, res) => {
    await getUserMovies(req, res);
});

async function getUserMovies(req, res) {
    try {
        const userId = req.user.id;
        const { sortBy = 'created_at', sortOrder = 'desc' } = req.query;
        
        // Validate sortBy parameter
        const validSortFields = ['title', 'created_at', 'release_date', 'user_rating', 'no_of_times_watched'];
        const sortField = validSortFields.includes(sortBy) ? sortBy : 'created_at';
        
        // Validate sortOrder parameter
        const order = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
        
        // Handle null values for sorting (put nulls last)
        let orderClause;
        if (sortField === 'user_rating' || sortField === 'release_date') {
            orderClause = `${sortField} ${order} NULLS LAST`;
        } else {
            orderClause = `${sortField} ${order}`;
        }
        
        const result = await pool.query(`SELECT * FROM movies WHERE user_id = $1 ORDER BY ${orderClause}`, [userId]);
        res.json(result.rows); // Send the movies from your database back to the frontend
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
}

// Step 3: Create the Add/Delete Movies Endpoints
// These endpoints handle saving and deleting movies in your database.
app.post('/api/movies', isAuthenticated, async (req, res) => {
    await addMovie(req, res);
});

async function addMovie(req, res) {
    const { tmdb_id, title, director, actors, description, genre, list_name, no_of_times_watched, user_rating, user_review, poster_path, release_date } = req.body;
    const userId = req.user.id;

    // First check if the table has the new columns, if not add them
    try {
        await pool.query(`
            ALTER TABLE movies
            ADD COLUMN IF NOT EXISTS poster_path TEXT,
            ADD COLUMN IF NOT EXISTS release_date DATE
        `);
    } catch (alterError) {
        console.log('Table already has new columns or error:', alterError.message);
    }

    const sql = `
        INSERT INTO movies (tmdb_id, title, director, actors, description, genre, list_name, no_of_times_watched, user_rating, user_review, poster_path, release_date, user_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING id
    `;
    try {
        const result = await pool.query(sql, [tmdb_id, title, director, actors, description, genre, list_name, no_of_times_watched, user_rating, user_review, poster_path, release_date, userId]);
        res.json({ id: result.rows[0].id, message: 'Movie added successfully!' });
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
}

app.delete('/api/movies/:id', isAuthenticated, async (req, res) => {
    await deleteMovie(req, res);
});

async function deleteMovie(req, res) {
    const { id } = req.params; // Get the movie ID from the URL
    const userId = req.user.id;
    const sql = 'DELETE FROM movies WHERE id = $1 AND user_id = $2';
    try {
        const result = await pool.query(sql, [id, userId]);
        if (result.rowCount === 0) {
            res.status(404).json({ error: 'Movie not found or unauthorized' });
        } else {
            res.json({ message: 'Movie deleted successfully!' });
        }
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
}

// Update movie list (move between watchlist and watched)
app.put('/api/movies/:id', isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const { list_name, no_of_times_watched } = req.body;
    const userId = req.user.id;
    
    const sql = 'UPDATE movies SET list_name = $1, no_of_times_watched = $2 WHERE id = $3 AND user_id = $4';
    try {
        const result = await pool.query(sql, [list_name, no_of_times_watched || 0, id, userId]);
        if (result.rowCount === 0) {
            res.status(404).json({ error: 'Movie not found or unauthorized' });
        } else {
            res.json({ message: 'Movie updated successfully!' });
        }
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Update movie rating and review
app.patch('/api/movies/:id/rating', isAuthenticated, async (req, res) => {
    const { id } = req.params;
    const { user_rating, user_review } = req.body;
    const userId = req.user.id;
    
    if (user_rating !== undefined && user_rating !== null && (user_rating < 1 || user_rating > 10)) {
        return res.status(400).json({ error: 'Rating must be between 1 and 10' });
    }
    
    const sql = 'UPDATE movies SET user_rating = $1, user_review = $2 WHERE id = $3 AND user_id = $4';
    try {
        const result = await pool.query(sql, [user_rating, user_review, id, userId]);
        if (result.rowCount === 0) {
            res.status(404).json({ error: 'Movie not found or unauthorized' });
        } else {
            res.json({ message: 'Rating and review updated successfully!' });
        }
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Community Reviews Endpoints

// Get community ratings and reviews for a movie
app.get('/api/community/movie/:tmdbId', async (req, res) => {
    const { tmdbId } = req.params;
    const { limit = 10, offset = 0 } = req.query;
    
    try {
        const statsQuery = `
            SELECT 
                COUNT(*) as total_reviews,
                ROUND(AVG(rating), 1) as average_rating
            FROM movie_reviews 
            WHERE tmdb_id = $1 AND rating IS NOT NULL
        `;
        const statsResult = await pool.query(statsQuery, [tmdbId]);
        
        const reviewsQuery = `
            SELECT 
                mr.id,
                mr.rating,
                mr.review_text,
                mr.created_at,
                mr.updated_at,
                u.first_name,
                u.last_name
            FROM movie_reviews mr
            JOIN users u ON mr.user_id = u.id
            WHERE mr.tmdb_id = $1
            ORDER BY mr.created_at DESC
            LIMIT $2 OFFSET $3
        `;
        const reviewsResult = await pool.query(reviewsQuery, [tmdbId, limit, offset]);
        
        res.json({
            stats: statsResult.rows[0],
            reviews: reviewsResult.rows
        });
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Submit or update community review
app.post('/api/community/movie/:tmdbId', isAuthenticated, async (req, res) => {
    const { tmdbId } = req.params;
    const { rating, review_text } = req.body;
    const userId = req.user.id;
    
    if (!rating) {
        return res.status(400).json({ error: 'Rating is required' });
    }
    
    if (rating < 1 || rating > 10) {
        return res.status(400).json({ error: 'Rating must be between 1 and 10' });
    }
    
    try {
        const sql = `
            INSERT INTO movie_reviews (tmdb_id, user_id, rating, review_text)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (tmdb_id, user_id) 
            DO UPDATE SET rating = $3, review_text = $4, updated_at = CURRENT_TIMESTAMP
            RETURNING id
        `;
        const result = await pool.query(sql, [tmdbId, userId, rating, review_text]);
        res.json({ 
            id: result.rows[0].id, 
            message: 'Review submitted successfully!' 
        });
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Delete community review
app.delete('/api/community/movie/:tmdbId', isAuthenticated, async (req, res) => {
    const { tmdbId } = req.params;
    const userId = req.user.id;
    
    try {
        const sql = 'DELETE FROM movie_reviews WHERE tmdb_id = $1 AND user_id = $2';
        const result = await pool.query(sql, [tmdbId, userId]);
        
        if (result.rowCount === 0) {
            res.status(404).json({ error: 'Review not found' });
        } else {
            res.json({ message: 'Review deleted successfully!' });
        }
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Get current user's review for a movie
app.get('/api/community/movie/:tmdbId/my-review', isAuthenticated, async (req, res) => {
    const { tmdbId } = req.params;
    const userId = req.user.id;
    
    try {
        const sql = 'SELECT * FROM movie_reviews WHERE tmdb_id = $1 AND user_id = $2';
        const result = await pool.query(sql, [tmdbId, userId]);
        
        if (result.rows.length === 0) {
            res.json({ review: null });
        } else {
            res.json({ review: result.rows[0] });
        }
    } catch (err) {
        console.error('Database error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Initialize sexual content keywords before starting server
initializeSexualKeywords().then(() => {
    app.listen(port, '0.0.0.0', () => {
        console.log(`Server is listening on port ${port}`);
    });
}).catch((error) => {
    console.error('Failed to initialize content filtering:', error);
    process.exit(1);
});

