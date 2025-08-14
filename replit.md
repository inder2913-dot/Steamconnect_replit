# Overview

This is a real-time video streaming application that enables users to broadcast and receive live video streams through WebRTC technology. The application features a modern web interface built with React and shadcn/ui components, with real-time communication handled via Socket.IO and Express.js backend. Users can stream their camera feed to multiple viewers, with support for audio/video controls and connection status monitoring.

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
- **Video Streaming**: WebRTC-based peer-to-peer video streaming with STUN server configuration
- **Real-time Signaling**: Socket.IO handles offer/answer exchange and ICE candidate signaling
- **Connection Management**: User role separation (senders/receivers) with live count tracking
- **Media Controls**: Audio/video toggle, stream start/stop functionality
- **Connection Status**: Real-time feedback on streaming and connection states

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