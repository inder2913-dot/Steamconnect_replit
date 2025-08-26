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
- **COORDINATE TRANSFORMATION FIX (Aug 18, 2025)**: Fixed coordinate transformation bugs causing annotation misalignment between agent and user views - implemented enhanced VideoAnnotationCanvas component with proper video layout scaling for pen, square, and arrow annotations while preserving perfect circle functionality with normalized coordinates (nx, ny, nr)
- **SESSION PERSISTENCE FIX (Aug 18, 2025)**: Fixed critical issue where sessions continued showing as active after user disconnections - implemented real-time session status checking in GET /api/sessions endpoint and added automatic cleanup of inactive sessions every minute to ensure accurate session reporting
- **SESSION TERMINATION FIX (Aug 18, 2025)**: Resolved agent session termination not reaching users - fixed role conflicts between WebRTC and session management by implementing fallback authorization checking and enhanced agent host role preservation
- **CAMERA SWITCHING FIX (Aug 18, 2025)**: Fixed "play() request interrupted" error when switching between front/back cameras - implemented proper stream cleanup and error handling to prevent user-facing errors during camera transitions
- **HEXAWARE CORPORATE BRANDING (Aug 18, 2025)**: Applied comprehensive Hexaware corporate design language throughout the application while maintaining "AugVue" product name - implemented Hexaware deep blue color scheme (#0F4C81), Inter typography, professional gradients, custom CSS components, dark/light theme support with theme toggle buttons, and updated all UI elements to reflect Hexaware's corporate identity. Updated branding text from "Powered by Hexaware" to "A Hexaware Product" across all portals and refined agent portal layout with cleaner interface structure
- **AGENT PORTAL UX IMPROVEMENT (Aug 18, 2025)**: Replaced empty "Active Sessions" list with comprehensive step-by-step instructions and tool reference guide - agents now see clear guidance on session creation, connection process, and detailed descriptions of all available tools (drawing, freeze, camera switching, annotations, audio controls, session management) with visual icons and helpful tips for optimal remote assistance workflow
- **AGENT MICROPHONE SYSTEM (Aug 18, 2025)**: Implemented proper agent-to-user audio communication system - agents now have their own microphone control in the Actions section of annotation tools (replacing user audio control), agent microphone starts muted by default for privacy, integrated with WebRTC for bidirectional audio transmission, and added proper microphone permission handling for agent communication capabilities
- **MULTI-AGENT AUTHENTICATION SYSTEM (Aug 18, 2025)**: Implemented comprehensive authentication system with login page for agent portal access - includes JWT-based session management, SAML/Azure Entra ID integration endpoints, logout functionality, and comprehensive setup guide for enterprise SSO deployment. Agents must now authenticate before accessing the portal with support for both email/password and SAML authentication methods
- **ADMIN DASHBOARD SYSTEM (Aug 18, 2025)**: Created comprehensive admin portal at /admin with role-based access control - includes agent management (create, view, update status), session analytics and reports, system configuration settings, SAML configuration interface, session recordings management, and real-time dashboard with key metrics. Admin users automatically redirect to admin dashboard upon login while regular agents go to agent portal
- **TANOSHII ENTERPRISE PLATFORM (Aug 25, 2025)**: Created comprehensive enterprise support platform superset at /tanoshii that encompasses AugVue and provides navigation to additional enterprise tools including chat channels, AI chatbots, ticketing systems, DEX platform, and remote automation endpoints. Designed as a GoTo Resolve-style enterprise platform with modular architecture, comprehensive analytics dashboard, cloud integrations, and enterprise security features
- **MICROSOFT TEAMS INTEGRATION (Aug 26, 2025)**: Implemented comprehensive Microsoft Teams app integration for AugVue Support chat system - created Teams bot with adaptive cards, command handling (start chat, status, end chat, help), bidirectional messaging between Teams users and web-based agents, conversation state management, Bot Framework v4 integration with Socket.IO, complete setup guide with Azure app registration instructions, and seamless integration with existing chat database and agent portal

## Application Structure
- **User Portal (/)**: Users enter 6-digit PIN to join sessions and stream their camera
- **Agent Portal (/agent)**: Agents create sessions, receive user video, and draw real-time annotations
- **Admin Dashboard (/admin)**: Admin-only portal for managing agents, viewing session reports, and configuring system settings
- **Tanoshii Platform (/tanoshii)**: Enterprise superset platform encompassing AugVue and other enterprise support tools with modular architecture for chat, chatbots, ticketing, DEX, and remote automations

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