# Overview

This is a CareAR-like remote assistance application that enables real-time video collaboration between agents and users through WebRTC technology. The application features PIN-based session management, live video streaming, and real-time annotation tools for remote support scenarios. Built with React and shadcn/ui components, it provides professional remote assistance capabilities similar to enterprise AR support platforms.

**Recent Updates (August 2025):**
- Implemented reference-based annotation system with video overlay positioning
- Fixed annotation delivery from agent to user using proper Socket.IO room broadcasting
- Enhanced UI to match professional CareAR-style interface with clean video feeds
- Resolved WebRTC connectivity issues for stable peer-to-peer video streaming
- **CRITICAL FIX (Aug 16, 2025)**: Fixed stream cleanup bug where user camera continued running after clicking "End Session" - now properly stops all media tracks and cleans up WebRTC connections
- **SECURITY FIX (Aug 16, 2025)**: Fixed major vulnerability where users could enter sessions with ANY 6-digit PIN - now validates PINs against actual active sessions with rate limiting and automatic session expiration
- **UX FIX (Aug 16, 2025)**: Added proper agent session state management - agents are automatically returned to dashboard when users disconnect or leave sessions
- **ANNOTATION FIX (Aug 16, 2025)**: Fixed annotation boundary detection - annotations now auto-complete when dragged outside video feed instead of breaking
- **SESSION MANAGEMENT FIX (Aug 16, 2025)**: Added proper session cancellation - when agents end sessions, users are automatically returned to PIN entry page with notification
- **ANNOTATION TOOLS ENHANCEMENT (Aug 16, 2025)**: Added comprehensive annotation toolkit with 6 professional tools (pen, highlighter, text, circles, squares, pointed arrows) and moved tools panel to right side of video feed for optimal agent workflow
- **LAYOUT IMPROVEMENT (Aug 16, 2025)**: Implemented side-by-side layout with video feed taking 3/4 width and annotation tools panel in dedicated 1/4 width sidebar for professional remote assistance interface
- **VIDEO FREEZE FUNCTIONALITY (Aug 16, 2025)**: Implemented true video freeze capability - when agent clicks freeze button, both agent and user video streams pause at the current frame, allowing precise annotation on static content. Unfreeze resumes live video feed.
- **CLEAR ALL FIX (Aug 16, 2025)**: Fixed Clear All button to properly clear annotations from both agent and user screens by implementing direct DOM canvas clearing to handle multiple annotation canvas elements
- **ANNOTATION PERSISTENCE FIX (Aug 17, 2025)**: Completely resolved annotation persistence issue where old annotations reappeared after clearing - implemented comprehensive clear-annotations socket system with proper storedAnnotations state management and multiple clearing handlers for complete annotation removal
- **SOCKET COMMUNICATION BREAKTHROUGH (Aug 17, 2025)**: Successfully confirmed socket communication works perfectly - annotations reach user browser and render on canvas, but coordinate mapping is severely misaligned (agent right side appears on user left side)
- **COORDINATE MAPPING SUCCESS (Aug 17, 2025)**: Fixed major coordinate misalignment issue with proper aspect ratio handling - implemented uniform scaling and center offset to map agent's 180x320 portrait coordinates to user's landscape canvas. Annotations now appear in correct relative positions with agent right-side drawings appearing on user's right side
- **COORDINATE SYSTEM OVERHAUL (Aug 18, 2025)**: Completely rebuilt coordinate mapping with dynamic canvas sizing - canvas now uses actual screen dimensions instead of hardcoded values, with proper scaling ratios calculated in real-time. Agent coordinates are precisely transformed using (User screen size ÷ Agent canvas size) formula
- **ANNOTATION DRAWING ASSISTANT (Aug 18, 2025)**: Implementing intelligent drawing assistant with real-time feedback system to guide agents in creating effective annotations on user video feeds

## Application Structure
- **User Portal (/)**: Users enter 6-digit PIN to join sessions and stream their camera
- **Agent Portal (/agent)**: Agents create sessions, receive user video, and draw real-time annotations

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript in non-RSC mode
- **Build Tool**: Vite for development and production builds
- **UI Framework**: shadcn/ui components with Radix UI primitives
- **Styling**: Tailwind CSS with custom design system using CSS variables
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: React hooks with custom WebRTC and Socket.IO hooks
- **Data Fetching**: TanStack Query (React Query) for server state management

## Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Real-time Communication**: Socket.IO for WebSocket connections
- **WebRTC Signaling**: Custom Socket.IO event handlers for peer connection setup
- **Session Storage**: In-memory storage with extensible interface for future database integration
- **Development**: Hot module replacement with Vite middleware integration

## Core Features
- **PIN-Based Sessions**: 6-digit numeric session codes for secure host-guest pairing
- **Video Streaming**: WebRTC-based peer-to-peer video streaming with STUN server configuration
- **Real-time Signaling**: Socket.IO handles offer/answer exchange and ICE candidate signaling
- **Role Management**: Agent/user role separation with session-specific permissions
- **Annotation System**: Real-time drawing overlay on agent's video feed with live transmission to user's screen
- **Professional UI**: CareAR-like interface with clean video display and annotation tools
- **Media Controls**: Video toggle, session end/leave functionality
- **Session Management**: Active session tracking, auto-cleanup on host disconnect

## Data Storage Solutions
- **Database ORM**: Drizzle ORM configured for PostgreSQL with type-safe schema definitions
- **Schema Management**: Shared schema between client and server with Zod validation
- **Migration System**: Drizzle Kit for database migrations and schema evolution
- **Storage Interface**: Abstracted storage layer supporting both in-memory and database backends

## Authentication and Authorization
- **User Schema**: Basic user model with username/password fields
- **Storage Layer**: Pluggable authentication system with memory and database storage options
- **Session Management**: Prepared for PostgreSQL session storage with connect-pg-simple

## External Dependencies
- **Database**: PostgreSQL via Neon Database serverless driver
- **WebRTC Infrastructure**: Google STUN servers for NAT traversal
- **UI Components**: Extensive Radix UI component library for accessible interfaces
- **Development Tools**: Replit integration with cartographer and runtime error overlay
- **Fonts**: Google Fonts integration (Architects Daughter, DM Sans, Fira Code, Geist Mono)

The application follows a monorepo structure with shared types and schemas, enabling type safety across the full stack while maintaining clear separation between client and server concerns.