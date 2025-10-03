// Global variables
let searchTimeout = null;
let cachedMovies = [];
let currentSort = { sortBy: 'created_at', sortOrder: 'desc' };
let currentUser = null;

// Utility functions
const API_BASE = '';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

// DOM helpers
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

// Show/hide elements
const show = (element) => element?.classList.remove('hidden');
const hide = (element) => element?.classList.add('hidden');

// Authentication functions
async function checkAuthStatus() {
    try {
        const response = await fetch('/api/auth/user');
        if (response.ok) {
            currentUser = await response.json();
            updateNavigation(true);
        } else {
            currentUser = null;
            updateNavigation(false);
        }
    } catch (error) {
        console.log('Not authenticated');
        currentUser = null;
        updateNavigation(false);
    }
}

function updateNavigation(isAuthenticated) {
    const loginBtn = $('#loginBtn');
    const registerBtn = $('#registerBtn');
    const logoutBtn = $('#logoutBtn');
    
    if (isAuthenticated) {
        loginBtn?.style.setProperty('display', 'none');
        registerBtn?.style.setProperty('display', 'none');
        logoutBtn?.style.setProperty('display', 'block');
    } else {
        loginBtn?.style.setProperty('display', 'block');
        registerBtn?.style.setProperty('display', 'block');
        logoutBtn?.style.setProperty('display', 'none');
    }
}

async function logout() {
    try {
        await fetch('/api/auth/logout', { method: 'POST' });
        currentUser = null;
        updateNavigation(false);
        window.location.href = '/login.html';
    } catch (error) {
        console.error('Logout error:', error);
    }
}

// Initialize app based on current page
document.addEventListener('DOMContentLoaded', () => {
    // Check authentication status first
    checkAuthStatus();
    
    // Set up logout button handler
    const logoutBtn = $('#logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }
    
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    switch (currentPage) {
        case 'index.html':
        case '':
            initHomePage();
            break;
        case 'watchlist.html':
            initWatchlistPage();
            break;
        case 'watched.html':
            initWatchedPage();
            break;
        case 'film.html':
            initFilmPage();
            break;
    }
});

// Home Page Functions
function initHomePage() {
    // Initialize background video
    const bgVideo = $('#bgVideo');
    if (bgVideo) {
        bgVideo.play().catch(() => {});
    }
    
    const searchInput = $('#searchInput');
    const clearSearchBtn = $('#clearSearch');
    const searchHint = $('#searchHint');
    const resultsGrid = $('#resultsGrid');
    const loadingRow = $('#loadingRow');
    const emptyState = $('#emptyState');

    if (!searchInput) return;

    // Search input handler
    searchInput.addEventListener('input', (e) => {
        const query = e.target.value.trim();
        
        if (query.length === 0) {
            clearSearch();
            return;
        }

        show(clearSearchBtn);
        hide(searchHint);
        
        // Debounce search
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchMovies(query);
        }, 300);
    });

    // Clear search button
    clearSearchBtn?.addEventListener('click', clearSearch);

    function clearSearch() {
        searchInput.value = '';
        hide(clearSearchBtn);
        show(searchHint);
        resultsGrid.innerHTML = '';
        show(emptyState);
        emptyState.textContent = 'Start typing to search for a movie.';
    }

    async function searchMovies(query) {
        show(loadingRow);
        hide(emptyState);
        resultsGrid.innerHTML = '';

        try {
            const response = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(query)}`);
            const movies = await response.json();

            hide(loadingRow);

            if (!movies || movies.length === 0) {
                show(emptyState);
                emptyState.textContent = 'No movies found. Try a different search.';
                return;
            }

            displaySearchResults(movies);
        } catch (error) {
            console.error('Search error:', error);
            hide(loadingRow);
            show(emptyState);
            emptyState.textContent = 'Error searching movies. Please try again.';
        }
    }

    function displaySearchResults(movies) {
        // Filter out any adult content as an additional safety measure
        const filteredMovies = movies.filter(movie => !movie.adult);
        
        resultsGrid.innerHTML = filteredMovies.map(movie => `
            <div class="movie-card poster-hover">
                <div onclick="goToMovieDetails(${movie.id})" class="movie-poster-link" style="cursor: pointer;">
                    <img 
                        src="${movie.poster_path ? TMDB_IMAGE_BASE + movie.poster_path : '/api/placeholder/300/450'}" 
                        alt="${movie.title}"
                        class="movie-card-poster"
                        onerror="this.src='/api/placeholder/300/450'"
                    >
                </div>
                <div class="movie-card-content">
                    <h3 class="movie-card-title">${movie.title}</h3>
                    <p class="movie-card-year">${movie.release_date ? new Date(movie.release_date).getFullYear() : 'Unknown'}</p>
                    <div style="margin-top: 0.5rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
                        <button onclick="addToList('watchlist', ${movie.id}, ${JSON.stringify(movie).replace(/"/g, '&quot;')})" class="btn btn-primary" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                            Watchlist
                        </button>
                        <button onclick="addToList('watched', ${movie.id}, ${JSON.stringify(movie).replace(/"/g, '&quot;')})" class="btn btn-secondary" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                            Watched
                        </button>
                    </div>
                </div>
            </div>
        `).join('');
    }
}

// Watchlist Page Functions
function initWatchlistPage() {
    const watchlistGrid = $('#watchlistGrid');
    const emptyWatchlist = $('#emptyWatchlist');
    const clearWatchlistBtn = $('#clearWatchlist');
    const sortSelect = $('#watchlistSort');

    // Restore saved sort preference or set default
    const savedSort = localStorage.getItem('watchlist-sort') || 'created_at-desc';
    const [sortBy, sortOrder] = savedSort.split('-');
    currentSort = { sortBy, sortOrder };
    
    if (sortSelect) {
        sortSelect.value = savedSort;
    }

    loadMoviesByList('watchlist', watchlistGrid, emptyWatchlist);

    // Add sort event listener
    sortSelect?.addEventListener('change', (e) => {
        const [sortBy, sortOrder] = e.target.value.split('-');
        currentSort = { sortBy, sortOrder };
        localStorage.setItem('watchlist-sort', e.target.value);
        loadMoviesByList('watchlist', watchlistGrid, emptyWatchlist);
    });

    clearWatchlistBtn?.addEventListener('click', () => {
        if (confirm('Are you sure you want to clear your entire watchlist?')) {
            clearMoviesList('watchlist');
        }
    });
}

// Watched Page Functions
function initWatchedPage() {
    const watchedGrid = $('#watchedGrid');
    const emptyWatched = $('#emptyWatched');
    const clearWatchedBtn = $('#clearWatched');
    const sortSelect = $('#watchedSort');

    // Restore saved sort preference or set default
    const savedSort = localStorage.getItem('watched-sort') || 'created_at-desc';
    const [sortBy, sortOrder] = savedSort.split('-');
    currentSort = { sortBy, sortOrder };
    
    if (sortSelect) {
        sortSelect.value = savedSort;
    }

    loadMoviesByList('watched', watchedGrid, emptyWatched);

    // Add sort event listener
    sortSelect?.addEventListener('change', (e) => {
        const [sortBy, sortOrder] = e.target.value.split('-');
        currentSort = { sortBy, sortOrder };
        localStorage.setItem('watched-sort', e.target.value);
        loadMoviesByList('watched', watchedGrid, emptyWatched);
    });

    clearWatchedBtn?.addEventListener('click', () => {
        if (confirm('Are you sure you want to clear your entire watched list?')) {
            clearMoviesList('watched');
        }
    });
}

// Film Details Page Functions
function initFilmPage() {
    const movieId = getMovieIdFromUrl();
    if (movieId) {
        loadMovieDetails(movieId);
    }
}

// Shared Functions
async function loadMoviesByList(listType, gridElement, emptyElement) {
    if (!gridElement || !emptyElement) return;

    try {
        // Add sorting parameters to the API call
        const sortParams = new URLSearchParams({
            sortBy: currentSort.sortBy,
            sortOrder: currentSort.sortOrder
        });
        
        const response = await fetch(`${API_BASE}/api/movies?${sortParams}`);
        
        if (response.status === 401) {
            // Authentication required - show friendly message
            show(emptyElement);
            emptyElement.innerHTML = `
                <div style="text-align: center;">
                    <p>Please login to view your ${listType}</p>
                    <a href="login.html" class="btn btn-primary" style="display: inline-block; margin-top: 1rem; padding: 0.75rem 1.5rem; text-decoration: none;">
                        Go to Login
                    </a>
                </div>
            `;
            gridElement.innerHTML = '';
            return;
        }
        
        const allMovies = await response.json();
        const filteredMovies = allMovies.filter(movie => movie.list_name === listType);

        if (filteredMovies.length === 0) {
            show(emptyElement);
            gridElement.innerHTML = '';
            return;
        }

        hide(emptyElement);
        displayMovieGrid(filteredMovies, gridElement, listType);
    } catch (error) {
        console.error(`Error loading ${listType}:`, error);
        show(emptyElement);
        emptyElement.textContent = `Error loading ${listType}. Please refresh the page.`;
    }
}

function displayMovieGrid(movies, gridElement, listType = null) {
    gridElement.innerHTML = movies.map(movie => {
        // Use poster_path from our database or construct TMDB URL from stored path
        let posterSrc = '/api/placeholder/300/450';
        if (movie.poster_path) {
            // If it's already a full URL, use it; otherwise construct TMDB URL
            posterSrc = movie.poster_path.startsWith('http') ? movie.poster_path : TMDB_IMAGE_BASE + movie.poster_path;
        }
        
        // Determine what actions to show based on current list
        let actionButtons = '';
        if (listType === 'watchlist') {
            actionButtons = `
                <div style="margin-top: 0.75rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    <button onclick="moveToWatched(${movie.id})" class="btn btn-secondary" style="font-size: 0.75rem; padding: 0.25rem 0.5rem; flex: 1;">
                        ✓ Mark as Watched
                    </button>
                    <button onclick="removeFromCollection(${movie.id})" class="btn clear-btn-main" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                        Remove
                    </button>
                </div>
            `;
        } else if (listType === 'watched') {
            actionButtons = `
                <div style="margin-top: 0.75rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
                    <button onclick="moveToWatchlist(${movie.id})" class="btn btn-primary" style="font-size: 0.75rem; padding: 0.25rem 0.5rem; flex: 1;">
                        ← Back to Watchlist
                    </button>
                    <button onclick="removeFromCollection(${movie.id})" class="btn clear-btn-main" style="font-size: 0.75rem; padding: 0.25rem 0.5rem;">
                        Remove
                    </button>
                </div>
            `;
        }
        
        return `
            <div class="movie-card poster-hover">
                <a href="film.html?id=${movie.tmdb_id}" class="movie-poster-link">
                    <img 
                        src="${posterSrc}" 
                        alt="${movie.title}"
                        class="movie-card-poster"
                        onerror="this.src='/api/placeholder/300/450'"
                    >
                </a>
                <div class="movie-card-content">
                    <h3 class="movie-card-title">${movie.title}</h3>
                    <p class="movie-card-year">${movie.release_date ? new Date(movie.release_date).getFullYear() : 'Year unknown'}</p>
                    ${movie.user_rating ? `<p class="movie-card-year">⭐ ${movie.user_rating}/10</p>` : ''}
                    ${actionButtons}
                </div>
            </div>
        `;
    }).join('');
}

async function loadMovieDetails(tmdbId) {
    const movieDetails = $('#movieDetails');
    if (!movieDetails) return;

    // Show loading state
    movieDetails.innerHTML = '<p>Loading movie details...</p>';

    try {
        // First try to get from our database
        let userMovie = null;
        const dbResponse = await fetch(`${API_BASE}/api/movies`);
        if (dbResponse.ok) {
            const userMovies = await dbResponse.json();
            userMovie = userMovies.find(movie => movie.tmdb_id == tmdbId);
        }

        let tmdbMovie;
        
        if (userMovie) {
            // If we have the movie in our database, search by title for more reliable results
            const tmdbResponse = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(userMovie.title)}`);
            const tmdbMovies = await tmdbResponse.json();
            tmdbMovie = tmdbMovies.find(movie => movie.id == tmdbId) || tmdbMovies[0];
        } else {
            // If we don't have it in database, get directly by TMDB ID
            const tmdbResponse = await fetch(`${API_BASE}/api/movie/${tmdbId}`);
            if (tmdbResponse.ok) {
                tmdbMovie = await tmdbResponse.json();
            }
        }

        if (!tmdbMovie) {
            movieDetails.innerHTML = '<div class="empty-state">Movie not found. Please try searching from the home page.</div>';
            return;
        }

        displayMovieDetails(tmdbMovie, userMovie);
        
        // Load trailer after displaying movie details
        loadMovieTrailer(tmdbId, tmdbMovie);
        
        // Load watch providers after displaying movie details
        loadWatchProviders(tmdbId);
        
        // Load community reviews
        loadCommunityReviews(tmdbId);
    } catch (error) {
        console.error('Error loading movie details:', error);
        movieDetails.innerHTML = '<div class="empty-state">Error loading movie details. Please try again.</div>';
    }
}

function displayMovieDetails(movie, userMovie) {
    const movieDetails = $('#movieDetails');
    const isInCollection = !!userMovie;

    // Handle genres - TMDB API returns different formats
    let genresDisplay = '';
    if (movie.genres && movie.genres.length > 0) {
        // Direct API call returns genre objects with name property
        genresDisplay = `
            <div class="details-genres">
                ${movie.genres.map(genre => `<span class="genre-tag">${genre.name}</span>`).join('')}
            </div>
        `;
    } else if (movie.genre_ids && movie.genre_ids.length > 0) {
        // Search API returns genre IDs
        genresDisplay = `
            <div class="details-genres">
                ${movie.genre_ids.map(genreId => `<span class="genre-tag">Genre ${genreId}</span>`).join('')}
            </div>
        `;
    }

    movieDetails.innerHTML = `
        <div class="movie-details-grid">
            <div class="poster-section">
                <img 
                    src="${movie.poster_path ? TMDB_IMAGE_BASE + movie.poster_path : '/api/placeholder/300/450'}" 
                    alt="${movie.title}"
                    class="movie-card-poster"
                    style="border-radius: 1rem;"
                    onerror="this.src='/api/placeholder/300/450'"
                >
            </div>
            <div class="trailer-section">
                <!-- Trailer Container -->
                <div id="trailerContainer" class="trailer-container" style="display: none;">
                    <div class="trailer-header">
                        <i class="fas fa-play-circle play-icon"></i>
                        <h3>Official Trailer</h3>
                    </div>
                    <div class="trailer-wrapper">
                        <div id="trailerContent"></div>
                    </div>
                </div>
                
                <!-- Action Buttons Below Trailer -->
                <div class="trailer-actions" style="margin-top: 1.5rem; display: flex; gap: 1rem; flex-wrap: wrap;">
                    ${!isInCollection ? `
                        <button onclick="addToList('watchlist', ${movie.id}, ${JSON.stringify(movie).replace(/"/g, '&quot;')})" class="btn btn-primary" style="padding: 0.75rem 1.5rem; border-radius: 0.5rem; flex: 1;">
                            Add to Watchlist
                        </button>
                        <button onclick="addToList('watched', ${movie.id}, ${JSON.stringify(movie).replace(/"/g, '&quot;')})" class="btn btn-secondary" style="padding: 0.75rem 1.5rem; border-radius: 0.5rem; flex: 1;">
                            Mark as Watched
                        </button>
                    ` : `
                        <div style="color: #6ee7b7; font-weight: 600; padding: 0.75rem; text-align: center; background-color: rgba(110, 231, 183, 0.1); border-radius: 0.5rem; flex: 1;">
                            ✓ In your ${userMovie.list_name} list
                        </div>
                        <button onclick="removeFromCollection(${userMovie.id})" class="btn clear-btn-main" style="padding: 0.75rem 1.5rem; border-radius: 0.5rem;">
                            Remove from Collection
                        </button>
                    `}
                    <button onclick="openCommunityRatingModal(${movie.id})" class="btn btn-primary" style="padding: 0.75rem 1.5rem; border-radius: 0.5rem;">
                        ⭐ Rate & Review
                    </button>
                </div>
                
                <!-- Where to Watch Section -->
                <div id="watchProvidersContainer" class="watch-providers-section" style="display: none; margin-top: 1.5rem;">
                    <div class="watch-providers-header">
                        <i class="fas fa-tv"></i>
                        <h3>Where to watch</h3>
                    </div>
                    <div id="watchProvidersContent" class="watch-providers-content"></div>
                    <div class="watch-providers-footer">
                        <small>Powered by <a href="https://www.justwatch.com" target="_blank" rel="noopener">JustWatch</a></small>
                    </div>
                </div>
            </div>
            <div class="details-info">
                <h1 class="details-title">${movie.title}</h1>
                <p class="details-year">${movie.release_date ? new Date(movie.release_date).getFullYear() : 'Year unknown'}</p>
                
                ${movie.vote_average ? `<p>⭐ ${movie.vote_average.toFixed(1)}/10 (TMDB Rating)</p>` : ''}
                ${userMovie?.user_rating ? `<p>🎯 Your Rating: ${userMovie.user_rating}/10</p>` : ''}
                ${userMovie?.no_of_times_watched > 0 ? `<p>👁️ Watched ${userMovie.no_of_times_watched} time(s)</p>` : ''}
                
                <h3 class="details-plot-title">Plot</h3>
                <p class="details-plot">${movie.overview || 'No plot description available.'}</p>
                
                ${genresDisplay}
                
                ${userMovie?.user_review ? `
                    <div style="margin-top: 1.5rem; padding: 1rem; background-color: rgba(255,255,255,0.05); border-radius: 0.5rem;">
                        <h4>Your Review:</h4>
                        <p style="color: rgba(255,255,255,0.8); margin-top: 0.5rem;">${userMovie.user_review}</p>
                    </div>
                ` : ''}
                
                <!-- Community Ratings Section -->
                <div id="communityRatingsSection" style="margin-top: 2rem;">
                    <h3 style="margin-bottom: 1rem;">Community Ratings & Reviews</h3>
                    <div id="communityStats" style="padding: 1rem; background-color: rgba(255,255,255,0.05); border-radius: 0.5rem; margin-bottom: 1rem;">
                        Loading community ratings...
                    </div>
                    <div id="communityReviews"></div>
                </div>
            </div>
        </div>
    `;
}

// Load and display movie trailer
async function loadMovieTrailer(tmdbId, movie) {
    console.log('Loading trailer for movie ID:', tmdbId);
    console.log('Movie data:', { title: movie?.title, original_title: movie?.original_title });
    
    // Wait a bit to ensure DOM elements are ready
    setTimeout(async () => {
        const trailerContainer = $('#trailerContainer');
        const trailerContent = $('#trailerContent');
        
        console.log('Trailer container found:', !!trailerContainer);
        console.log('Trailer content found:', !!trailerContent);
        
        if (!trailerContainer || !trailerContent) {
            console.error('Trailer container elements not found');
            return;
        }
        
        try {
            console.log('Fetching trailer data...');
            
            // First try YouTube API for better results
            let data = null;
            let dataSource = 'youtube';
            
            try {
                const releaseYear = movie.release_date ? new Date(movie.release_date).getFullYear() : '';
                const youtubeResponse = await fetch(`${API_BASE}/api/youtube/search/${encodeURIComponent(movie.title)}?year=${releaseYear}`);
                
                if (youtubeResponse.ok) {
                    data = await youtubeResponse.json();
                    console.log('YouTube API response:', data);
                } else {
                    console.log('YouTube API not available, falling back to TMDB');
                    throw new Error('YouTube API not available');
                }
            } catch (youtubeError) {
                console.log('YouTube search failed, trying TMDB:', youtubeError.message);
                // Fallback to TMDB if YouTube fails
                const tmdbResponse = await fetch(`${API_BASE}/api/movie/${tmdbId}/videos`);
                data = await tmdbResponse.json();
                dataSource = 'tmdb';
                console.log('TMDB API response:', data);
            }
            
            if (data && data.results && data.results.length > 0) {
                // Get the first (best quality) trailer
                const trailer = data.results[0];
                console.log('Using trailer:', trailer, 'from source:', dataSource);
                
                // Create ultra-clean YouTube embed with minimal UI
                const youtubeEmbed = `
                    <iframe 
                        src="https://www.youtube.com/embed/${trailer.key || trailer.id}?autoplay=1&mute=0&rel=0&modestbranding=1&controls=0&fs=0&iv_load_policy=3&disablekb=1&playsinline=1"
                        title="${trailer.name || 'Movie Trailer'}"
                        frameborder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowfullscreen>
                    </iframe>
                
                `;
                
                trailerContent.innerHTML = youtubeEmbed;
                trailerContainer.style.display = 'block';
                console.log('Trailer embedded successfully from', dataSource);
        } else {
            // Show "no trailer available" message with search suggestion
            console.log('No trailers found, showing message');
            trailerContent.innerHTML = `
                <div class="no-trailer">
                    <div style="text-align: center; padding: 2rem;">
                        <i class="fas fa-film" style="font-size: 3rem; color: rgba(255,255,255,0.3); margin-bottom: 1rem;"></i>
                        <h4 style="margin: 0 0 0.5rem 0; color: rgba(255,255,255,0.8);">No Trailer Found</h4>
                        <p style="margin: 0 0 1.5rem 0; color: rgba(255,255,255,0.6); font-size: 0.875rem;">
                            No trailer found via YouTube or TMDB
                        </p>
                        <div style="display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap;">
                            <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(movie.title + ' official trailer')}" 
                               target="_blank" 
                               class="btn btn-primary" 
                               style="padding: 0.5rem 1rem; text-decoration: none; font-size: 0.875rem;">
                                <i class="fab fa-youtube"></i> Search YouTube
                            </a>
                            <a href="https://www.imdb.com/find?q=${encodeURIComponent(movie.title)}" 
                               target="_blank" 
                               class="btn btn-secondary" 
                               style="padding: 0.5rem 1rem; text-decoration: none; font-size: 0.875rem;">
                                <i class="fas fa-external-link-alt"></i> Check IMDb
                            </a>
                        </div>
                    </div>
                </div>
            `;
            trailerContainer.style.display = 'block';
        }
    } catch (error) {
            console.error('Error loading movie trailer:', error);
            // Show error message instead of hiding container
            trailerContent.innerHTML = `
                <div class="no-trailer">
                    <div style="text-align: center; padding: 2rem;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: rgba(255,255,255,0.3); margin-bottom: 1rem;"></i>
                        <h4 style="margin: 0 0 0.5rem 0; color: rgba(255,255,255,0.8);">Error Loading Trailer</h4>
                        <p style="margin: 0 0 1.5rem 0; color: rgba(255,255,255,0.6); font-size: 0.875rem;">
                            There was an error loading the trailer. Try the manual search options below.
                        </p>
                        <div style="display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap;">
                            <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(movie.title + ' official trailer')}" 
                               target="_blank" 
                               class="btn btn-primary" 
                               style="padding: 0.5rem 1rem; text-decoration: none; font-size: 0.875rem;">
                                <i class="fab fa-youtube"></i> Search YouTube
                            </a>
                            <a href="https://www.imdb.com/find?q=${encodeURIComponent(movie.title)}" 
                               target="_blank" 
                               class="btn btn-secondary" 
                               style="padding: 0.5rem 1rem; text-decoration: none; font-size: 0.875rem;">
                                <i class="fas fa-external-link-alt"></i> Check IMDb
                            </a>
                        </div>
                    </div>
                </div>
            `;
            trailerContainer.style.display = 'block';
        }
    }, 500); // Wait 500ms for DOM to be ready
}

// Load and display watch providers (streaming platforms)
async function loadWatchProviders(tmdbId) {
    const watchProvidersContainer = $('#watchProvidersContainer');
    const watchProvidersContent = $('#watchProvidersContent');
    
    if (!watchProvidersContainer || !watchProvidersContent) {
        console.error('Watch providers container not found');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/api/movie/${tmdbId}/watch-providers`);
        
        if (!response.ok) {
            console.log('Watch providers API returned error:', response.status);
            watchProvidersContent.innerHTML = `
                <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                    <i class="fas fa-exclamation-circle" style="font-size: 2rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                    <p>Unable to load streaming information at this time.</p>
                </div>
            `;
            watchProvidersContainer.style.display = 'block';
            return;
        }
        
        const data = await response.json();
        
        // Default to US region, you can make this configurable
        const region = 'US';
        const providers = data.results?.[region];
        
        if (!providers || (!providers.flatrate && !providers.rent && !providers.buy)) {
            // No providers available - show message
            console.log('No watch providers available for this movie in', region);
            watchProvidersContent.innerHTML = `
                <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                    <i class="fas fa-info-circle" style="font-size: 2rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                    <p>Streaming information not available for your region.</p>
                </div>
            `;
            watchProvidersContainer.style.display = 'block';
            return;
        }
        
        // Build providers HTML
        let providersHTML = '';
        
        // Streaming (flatrate)
        if (providers.flatrate && providers.flatrate.length > 0) {
            providersHTML += `
                <div class="provider-category">
                    <h4>Stream</h4>
                    <div class="provider-list">
                        ${providers.flatrate.map(provider => `
                            <div class="provider-item">
                                <img 
                                    src="https://image.tmdb.org/t/p/original${provider.logo_path}" 
                                    alt="${provider.provider_name}"
                                    title="${provider.provider_name}"
                                />
                                <span>${provider.provider_name}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        // Rent
        if (providers.rent && providers.rent.length > 0) {
            providersHTML += `
                <div class="provider-category">
                    <h4>Rent</h4>
                    <div class="provider-list">
                        ${providers.rent.slice(0, 5).map(provider => `
                            <div class="provider-item">
                                <img 
                                    src="https://image.tmdb.org/t/p/original${provider.logo_path}" 
                                    alt="${provider.provider_name}"
                                    title="${provider.provider_name}"
                                />
                                <span>${provider.provider_name}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        // Buy
        if (providers.buy && providers.buy.length > 0) {
            providersHTML += `
                <div class="provider-category">
                    <h4>Buy</h4>
                    <div class="provider-list">
                        ${providers.buy.slice(0, 5).map(provider => `
                            <div class="provider-item">
                                <img 
                                    src="https://image.tmdb.org/t/p/original${provider.logo_path}" 
                                    alt="${provider.provider_name}"
                                    title="${provider.provider_name}"
                                />
                                <span>${provider.provider_name}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        
        if (providersHTML) {
            watchProvidersContent.innerHTML = providersHTML;
            watchProvidersContainer.style.display = 'block';
        }
        
    } catch (error) {
        console.error('Error loading watch providers:', error);
        watchProvidersContent.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
                <i class="fas fa-exclamation-circle" style="font-size: 2rem; margin-bottom: 1rem; opacity: 0.5;"></i>
                <p>Unable to load streaming information at this time.</p>
            </div>
        `;
        watchProvidersContainer.style.display = 'block';
    }
}

// Action Functions
async function addToList(listType, tmdbId, movieData = null) {
    try {
        let movie = movieData;
        
        // If no movie data provided, try to fetch it
        if (!movie) {
            try {
                // First try to get movie directly by TMDB ID
                const directResponse = await fetch(`${API_BASE}/api/movie/${tmdbId}`);
                if (directResponse.ok) {
                    movie = await directResponse.json();
                } else {
                    // Fallback: try searching by ID (less reliable)
                    const searchResponse = await fetch(`${API_BASE}/api/search?q=${tmdbId}`);
                    const movies = await searchResponse.json();
                    movie = movies.find(m => m.id == tmdbId) || movies[0];
                }
            } catch (fetchError) {
                console.error('Error fetching movie data:', fetchError);
            }
        }

        if (!movie) {
            alert('Movie not found. Please try searching again.');
            return;
        }
        
        // Filter out adult content
        if (movie.adult) {
            alert('This content is not available.');
            return;
        }

        // Handle genres from different API responses
        let genreString = '';
        if (movie.genre_ids && movie.genre_ids.length > 0) {
            // Search API returns genre IDs
            genreString = movie.genre_ids.join(',');
        } else if (movie.genres && movie.genres.length > 0) {
            // Direct API returns genre objects with names
            genreString = movie.genres.map(g => g.name).join(',');
        }

        const dbMovieData = {
            tmdb_id: movie.id,
            title: movie.title,
            director: '',
            actors: '',
            description: movie.overview || '',
            genre: genreString,
            list_name: listType,
            no_of_times_watched: listType === 'watched' ? 1 : 0,
            user_rating: null,
            user_review: '',
            poster_path: movie.poster_path || '',
            release_date: movie.release_date || ''
        };

        const addResponse = await fetch(`${API_BASE}/api/movies`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dbMovieData)
        });

        const result = await addResponse.json();

        if (addResponse.ok) {
            alert(`Movie added to ${listType}!`);
            window.location.reload();
        } else if (addResponse.status === 401) {
            // Authentication required - show friendly message
            const userChoice = confirm(`Please login to add movies to your ${listType}.\n\nWould you like to go to the login page now?`);
            if (userChoice) {
                window.location.href = 'login.html';
            }
        } else {
            alert('Error adding movie: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error adding movie:', error);
        alert('Error adding movie to collection: ' + (result.error || error.message || 'Unknown error'));
    }
}

async function removeFromCollection(movieId) {
    if (!confirm('Are you sure you want to remove this movie from your collection?')) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/api/movies/${movieId}`, {
            method: 'DELETE'
        });

        const result = await response.json();

        if (response.ok) {
            alert('Movie removed from collection!');
            window.location.reload();
        } else if (response.status === 401) {
            // Authentication required - show friendly message
            const userChoice = confirm('Please login to manage your movie collection.\n\nWould you like to go to the login page now?');
            if (userChoice) {
                window.location.href = 'login.html';
            }
        } else {
            alert('Error removing movie: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error removing movie:', error);
        alert('Error removing movie from collection: ' + (result.error || error.message || 'Unknown error'));
    }
}

async function clearMoviesList(listType) {
    try {
        const response = await fetch(`${API_BASE}/api/movies`);
        
        if (response.status === 401) {
            // Authentication required - show friendly message
            const userChoice = confirm('Please login to manage your movie collection.\n\nWould you like to go to the login page now?');
            if (userChoice) {
                window.location.href = 'login.html';
            }
            return;
        }
        
        const allMovies = await response.json();
        const moviesToDelete = allMovies.filter(movie => movie.list_name === listType);

        for (const movie of moviesToDelete) {
            await fetch(`${API_BASE}/api/movies/${movie.id}`, {
                method: 'DELETE'
            });
        }

        alert(`${listType} cleared!`);
        window.location.reload();
    } catch (error) {
        console.error(`Error clearing ${listType}:`, error);
        alert(`Error clearing ${listType}: ` + (error.message || 'Unknown error'));
    }
}

// Move movie from watchlist to watched
async function moveToWatched(movieId) {
    try {
        const response = await fetch(`${API_BASE}/api/movies/${movieId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                list_name: 'watched',
                no_of_times_watched: 1
            })
        });

        const result = await response.json();

        if (response.ok) {
            alert('Movie moved to watched list!');
            window.location.reload();
        } else if (response.status === 401) {
            // Authentication required - show friendly message
            const userChoice = confirm('Please login to manage your movie collection.\n\nWould you like to go to the login page now?');
            if (userChoice) {
                window.location.href = 'login.html';
            }
        } else {
            alert('Error moving movie: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error moving movie to watched:', error);
        alert('Error moving movie to watched list: ' + (result.error || error.message || 'Unknown error'));
    }
}

// Move movie from watched back to watchlist
async function moveToWatchlist(movieId) {
    try {
        const response = await fetch(`${API_BASE}/api/movies/${movieId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                list_name: 'watchlist',
                no_of_times_watched: 0
            })
        });

        const result = await response.json();

        if (response.ok) {
            alert('Movie moved back to watchlist!');
            window.location.reload();
        } else if (response.status === 401) {
            // Authentication required - show friendly message
            const userChoice = confirm('Please login to manage your movie collection.\n\nWould you like to go to the login page now?');
            if (userChoice) {
                window.location.href = 'login.html';
            }
        } else {
            alert('Error moving movie: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error moving movie to watchlist:', error);
        alert('Error moving movie to watchlist: ' + (result.error || error.message || 'Unknown error'));
    }
}

// Navigation Functions
function goToMovieDetails(tmdbId) {
    window.location.href = `film.html?id=${tmdbId}`;
}

function getMovieIdFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}

// Community Rating Functions
async function loadCommunityReviews(tmdbId) {
    try {
        const response = await fetch(`${API_BASE}/api/community/movie/${tmdbId}`);
        const data = await response.json();
        
        const statsContainer = $('#communityStats');
        const reviewsContainer = $('#communityReviews');
        
        if (statsContainer) {
            const { total_reviews, average_rating } = data.stats;
            if (total_reviews > 0) {
                statsContainer.innerHTML = `
                    <div style="display: flex; align-items: center; gap: 2rem; flex-wrap: wrap;">
                        <div>
                            <div style="font-size: 2rem; font-weight: bold; color: #fbbf24;">⭐ ${average_rating}/10</div>
                            <div style="color: rgba(255,255,255,0.6); margin-top: 0.25rem;">${total_reviews} ${total_reviews === 1 ? 'review' : 'reviews'}</div>
                        </div>
                    </div>
                `;
            } else {
                statsContainer.innerHTML = `
                    <p style="color: rgba(255,255,255,0.6);">No community reviews yet. Be the first to rate this movie!</p>
                `;
            }
        }
        
        if (reviewsContainer && data.reviews && data.reviews.length > 0) {
            reviewsContainer.innerHTML = '';
            data.reviews.forEach(review => {
                const reviewDiv = document.createElement('div');
                reviewDiv.style.cssText = 'padding: 1rem; background-color: rgba(255,255,255,0.05); border-radius: 0.5rem; margin-bottom: 1rem;';
                
                const headerDiv = document.createElement('div');
                headerDiv.style.cssText = 'display: flex; justify-content: space-between; align-items: start; margin-bottom: 0.5rem;';
                
                const authorDiv = document.createElement('div');
                const authorName = document.createElement('strong');
                authorName.textContent = `${review.first_name} ${review.last_name}`;
                authorDiv.appendChild(authorName);
                
                if (review.rating) {
                    const ratingSpan = document.createElement('span');
                    ratingSpan.style.cssText = 'color: #fbbf24; margin-left: 0.5rem;';
                    ratingSpan.textContent = `⭐ ${review.rating}/10`;
                    authorDiv.appendChild(ratingSpan);
                }
                
                const dateDiv = document.createElement('div');
                dateDiv.style.cssText = 'color: rgba(255,255,255,0.5); font-size: 0.875rem;';
                dateDiv.textContent = new Date(review.created_at).toLocaleDateString();
                
                headerDiv.appendChild(authorDiv);
                headerDiv.appendChild(dateDiv);
                reviewDiv.appendChild(headerDiv);
                
                if (review.review_text) {
                    const reviewText = document.createElement('p');
                    reviewText.style.cssText = 'color: rgba(255,255,255,0.8); margin-top: 0.5rem;';
                    reviewText.textContent = review.review_text;
                    reviewDiv.appendChild(reviewText);
                }
                
                reviewsContainer.appendChild(reviewDiv);
            });
        }
    } catch (error) {
        console.error('Error loading community reviews:', error);
        const statsContainer = $('#communityStats');
        if (statsContainer) {
            statsContainer.innerHTML = '<p style="color: rgba(255,255,255,0.6);">Unable to load community reviews.</p>';
        }
    }
}

async function openCommunityRatingModal(tmdbId) {
    const modal = $('#ratingModal');
    const ratingInput = $('#ratingInput');
    const reviewInput = $('#reviewInput');
    const modalTitle = $('#ratingModalTitle');
    
    if (!modal || !ratingInput || !reviewInput) return;
    
    try {
        const response = await fetch(`${API_BASE}/api/community/movie/${tmdbId}/my-review`, {
            credentials: 'include'
        });
        
        if (response.ok) {
            const data = await response.json();
            ratingInput.value = data.review?.rating || '';
            reviewInput.value = data.review?.review_text || '';
            modalTitle.textContent = data.review ? 'Edit Your Rating & Review' : 'Rate & Review This Movie';
        } else {
            ratingInput.value = '';
            reviewInput.value = '';
            modalTitle.textContent = 'Rate & Review This Movie';
        }
    } catch (error) {
        console.log('Could not load existing review:', error);
        ratingInput.value = '';
        reviewInput.value = '';
        modalTitle.textContent = 'Rate & Review This Movie';
    }
    
    modal.dataset.tmdbId = tmdbId;
    modal.style.display = 'flex';
}

function closeRatingModal() {
    const modal = $('#ratingModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

async function submitRating() {
    const modal = $('#ratingModal');
    const ratingInput = $('#ratingInput');
    const reviewInput = $('#reviewInput');
    const tmdbId = modal.dataset.tmdbId;
    
    if (!tmdbId) {
        alert('Error: Movie ID not found');
        return;
    }
    
    const rating = ratingInput.value ? parseFloat(ratingInput.value) : null;
    const review_text = reviewInput.value.trim() || null;
    
    if (!rating) {
        alert('Please enter a rating (1-10). Rating is required.');
        return;
    }
    
    if (rating < 1 || rating > 10) {
        alert('Please enter a rating between 1 and 10');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/api/community/movie/${tmdbId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                rating: rating,
                review_text: review_text
            })
        });
        
        const result = await response.json();
        
        if (response.ok) {
            closeRatingModal();
            alert('Rating and review saved successfully!');
            window.location.reload();
        } else if (response.status === 401) {
            alert('Please login to rate movies');
            window.location.href = 'login.html';
        } else {
            alert('Error saving rating: ' + (result.error || 'Unknown error'));
        }
    } catch (error) {
        console.error('Error submitting rating:', error);
        alert('Error submitting rating: ' + error.message);
    }
}

// Export functions for global access
window.addToList = addToList;
window.removeFromCollection = removeFromCollection;
window.goToMovieDetails = goToMovieDetails;
window.moveToWatched = moveToWatched;
window.moveToWatchlist = moveToWatchlist;
window.openCommunityRatingModal = openCommunityRatingModal;
window.closeRatingModal = closeRatingModal;
window.submitRating = submitRating;
