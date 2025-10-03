# Movie Tracker

## Overview

Movie Tracker is a full-stack web application for discovering, tracking, and organizing personal movie collections. Users can search for movies, add them to watchlists, mark them as watched, and rate/review their viewing experiences. The application features a community rating system where users can see ratings and reviews from other users. The application integrates with The Movie Database (TMDB) API for comprehensive movie data and metadata.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Technology Choice: Vanilla JavaScript (No Framework)**
- **Rationale**: Lightweight, no build step required, direct DOM manipulation for simple CRUD operations
- **Structure**: Traditional multi-page application (MPA) with separate HTML files for each view
- **State Management**: Global variables and browser session storage for authentication state
- **API Communication**: Native Fetch API for REST endpoints
- **Styling**: Custom CSS with CSS custom properties (design system approach)

**Key Design Patterns**:
- DOM helper functions (`$`, `$$`) for concise element selection
- Utility functions for show/hide, authentication checks
- Event-driven updates with no reactive framework
- Client-side routing handled by separate HTML pages

### Backend Architecture

**Framework: Express.js 5.1.0**
- **Rationale**: Mature, minimalist web framework with extensive middleware ecosystem
- **Authentication Strategy**: Session-based using Passport.js with local strategy
- **Password Security**: Bcrypt for hashing (rounds: configurable via environment)
- **Session Storage**: PostgreSQL-backed sessions via connect-pg-simple for persistence across restarts

**API Structure**:
- RESTful endpoints for movies (`/api/movies`)
- Authentication endpoints (`/api/auth/*`)
- TMDB proxy endpoints for movie search and details
- Community review endpoints (`/api/community/movie/:tmdbId`)
- Session-based authorization middleware protecting user-specific routes

**Caching Strategy**:
- In-memory Map-based caching for TMDB keyword lookups
- Memoization using `memoizee` library for frequently accessed API data
- Content filtering: Pre-cached sexual content keyword IDs to filter inappropriate content

**Database Access Pattern**:
- Direct PostgreSQL connection using `pg` Pool
- Raw SQL queries (no ORM)
- Connection pooling for performance
- Support for both `DATABASE_URL` (production) and individual connection params (local development)

### Data Storage

**Database: PostgreSQL**
- **Rationale**: Robust relational database with excellent JSON support, ACID compliance, and mature ecosystem
- **Connection Handling**: SSL enabled for production (Railway deployment), disabled for local development

**Schema Design**:

**Users Table**:
- Primary key: Auto-incrementing serial ID
- Authentication: Email (unique) + password hash
- Profile data: First name, last name, profile image URL
- Timestamps: Created/updated tracking

**Movies Table** (User-specific):
- Movie metadata: TMDB ID, title, director, actors, description, genre
- List categorization: `list_name` CHECK constraint ('watchlist', 'watched', 'favorites')
- User engagement: Watch count, user rating, review text
- External references: TMDB ID for syncing with external API
- Timestamps: Added date, last watched date

**Movie Reviews Table** (Community ratings):
- TMDB ID: Foreign key to movie via TMDB API
- User ID: Foreign key to users table with CASCADE delete
- Rating: Required DECIMAL(3,1) with CHECK constraint (1-10)
- Review text: Optional TEXT field for user reviews
- Timestamps: Created/updated tracking
- Unique constraint: (tmdb_id, user_id) - one review per user per movie
- Indexes: On tmdb_id and user_id for fast lookups

**Session Table**:
- Managed by connect-pg-simple
- Stores serialized session data
- Automatic cleanup of expired sessions

### Authentication System

**Strategy: Passport.js Local Strategy**
- Username field: Email address
- Password verification: Bcrypt comparison against stored hash
- Session serialization: User ID stored in session, full user object retrieved on deserialize

**Session Management**:
- Store: PostgreSQL via connect-pg-simple for horizontal scalability
- Cookie configuration: Secure flag in production, HTTP-only enabled
- Session secret: Environment variable (`SESSION_SECRET`)
- Trust proxy: Enabled for deployment behind reverse proxies (Railway)

**Authorization Pattern**:
- Middleware function checks `req.isAuthenticated()`
- Protected routes return 401 if not authenticated
- Client-side redirects to login page based on response status

## External Dependencies

### Third-Party APIs

**The Movie Database (TMDB) API**
- **Purpose**: Source of movie metadata, images, and search functionality
- **Authentication**: API key via environment variable (`TMDB_API_KEY`)
- **Endpoints Used**:
  - Movie search
  - Movie details
  - Keyword lookup (for content filtering)
  - Image assets
- **Rate Limiting**: Handled via memoization and caching
- **Content Filtering**: Keyword-based filtering to exclude adult/sexual content

### External Services

**Railway (Deployment Platform)**
- **Purpose**: Production hosting and PostgreSQL provisioning
- **Configuration**: `railway.json` with Nixpacks builder
- **Environment**: Provides `DATABASE_URL`, handles SSL certificates
- **Restart Policy**: ON_FAILURE with max 10 retries

### Key NPM Dependencies

**Authentication & Security**:
- `passport` + `passport-local`: Authentication middleware
- `bcrypt`: Password hashing
- `express-session`: Session management

**Database**:
- `pg`: PostgreSQL client
- `connect-pg-simple`: PostgreSQL session store

**HTTP & API**:
- `axios`: HTTP client for TMDB API calls
- `express`: Web framework

**Utilities**:
- `memoizee`: Function result caching
- `dotenv`: Environment configuration management

**Fonts & Icons**:
- Google Fonts (Inter): Typography
- Font Awesome 6.5.0: UI icons