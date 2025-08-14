# AugVue - Remote Visual Assistance Platform

## Overview

AugVue is a real-time remote visual assistance platform that enables secure, authenticated sessions between administrators and users. The system facilitates live video streaming, real-time annotation capabilities, and session management through a modern web interface. Built as a full-stack application with React frontend and Express backend, it provides seamless communication through WebSockets and WebRTC for optimal user experience.

**Current Status: ✅ FULLY FUNCTIONAL** - The application is successfully deployed and operational with all core features implemented and working. Both Admin Portal and User Portal interfaces are accessible and functional. WebSocket communication, session management, and WebRTC signaling are all working correctly. Video streaming requires hardware camera availability on client devices.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
The client application uses React with TypeScript, built using Vite for fast development and optimized production builds. The UI is constructed with shadcn/ui components providing a modern, accessible interface with Tailwind CSS for styling. The application follows a component-based architecture with custom hooks for managing complex state and interactions.

**Key Frontend Components:**
- **Dual Portal System**: Separate interfaces for admin and user roles with role-specific functionality
- **Real-time Communication**: WebSocket integration for instant messaging and session state synchronization
- **Video Streaming**: WebRTC implementation for peer-to-peer video communication
- **Annotation System**: Canvas-based drawing tools for real-time visual collaboration
- **Session Management**: PIN-based session joining and comprehensive session state tracking

### Backend Architecture
The server uses Express.js with TypeScript, implementing a RESTful API architecture combined with WebSocket support for real-time features. The application uses ES modules and follows modern Node.js patterns with proper error handling and middleware integration.

**Core Backend Features:**
- **WebSocket Server**: Real-time bidirectional communication for session management and annotations
- **Session Management**: PIN-based secure session creation and participant management
- **WebRTC Signaling**: Server-mediated peer connection establishment for video streaming
- **Storage Abstraction**: Interface-based storage system supporting both in-memory and persistent storage

### Data Storage
The application implements a flexible storage architecture using Drizzle ORM with PostgreSQL as the primary database. The system includes both persistent database storage and in-memory storage for development and testing scenarios.

**Database Schema:**
- **Users Table**: Authentication and user management with username/password storage
- **Sessions Table**: Comprehensive session tracking including PIN generation, status management, timing data, and configuration options
- **Annotations Table**: Real-time drawing data storage with JSON serialization for complex annotation objects

### Authentication and Session Management
The platform uses a PIN-based authentication system for secure session access. Sessions are created by administrators and joined by users through unique 6-digit PINs with configurable expiration times and status tracking.

**Session Lifecycle:**
- **Creation**: Admin-initiated with customizable session parameters
- **Connection**: PIN-based user authentication and role verification
- **Active State**: Real-time video streaming and annotation capabilities
- **Termination**: Graceful session cleanup with data persistence

### Real-time Communication
The system implements dual-channel communication using WebSockets for control messages and WebRTC for media streaming, ensuring optimal performance for different data types.

**Communication Channels:**
- **WebSocket**: Session state, annotations, control messages, and user presence
- **WebRTC**: Direct peer-to-peer video and audio streaming with STUN server configuration

### Development and Build System
The application uses modern development tooling with Vite for frontend bundling, TypeScript for type safety, and ESBuild for backend compilation. The configuration supports both development and production environments with appropriate optimizations.

## External Dependencies

### Database Services
- **Neon Database**: Cloud PostgreSQL service with serverless architecture
- **Drizzle ORM**: Type-safe database access with schema management and migration support

### UI Framework and Components
- **React**: Core frontend framework with hooks and modern patterns
- **shadcn/ui**: Comprehensive component library built on Radix UI primitives
- **Radix UI**: Accessible, unstyled UI components for complex interactions
- **Tailwind CSS**: Utility-first styling framework with custom design system

### Real-time Communication
- **WebSocket (ws)**: Native WebSocket implementation for real-time messaging
- **WebRTC**: Browser-native peer-to-peer communication for media streaming
- **STUN Servers**: Google's public STUN servers for NAT traversal

### Development Tools
- **Vite**: Fast build tool with hot module replacement and optimization
- **TypeScript**: Static type checking for enhanced development experience
- **TanStack Query**: Server state management with caching and synchronization
- **React Hook Form**: Form handling with validation and user experience optimization

### Authentication and Validation
- **Zod**: Runtime type validation and schema definition
- **Drizzle-Zod**: Integration between database schema and validation
- **Crypto**: Node.js native cryptography for secure PIN generation and user ID creation

## Recent Implementation (August 2025)

### Core Features Successfully Implemented
✅ **Database Schema**: Complete PostgreSQL schema with sessions, users, and annotations tables using Drizzle ORM
✅ **WebSocket Server**: Real-time bidirectional communication server with session management and message routing
✅ **REST API**: Session creation, PIN validation, and session management endpoints
✅ **Admin Portal**: Full-featured dashboard with PIN generation, session monitoring, and video streaming controls - **FULLY OPERATIONAL**
✅ **User Portal**: Mobile-optimized interface with PIN entry, camera permission flow, and session participation
✅ **WebRTC Integration**: Peer-to-peer video streaming between admin and user devices
✅ **Annotation System**: Real-time drawing and annotation tools for admin guidance overlay - **FULLY OPERATIONAL**
✅ **Session Management**: Complete lifecycle management with expiration, cleanup, and state synchronization
✅ **UI Components**: Modern shadcn/ui component library with responsive design
✅ **Error Handling**: Comprehensive error handling and user feedback systems
✅ **Session State Management**: Fixed React state synchronization for proper admin session activation

### Application Flow
1. **Admin Journey**: Generate 6-digit PIN → Monitor sessions → Connect to user video → Annotate instructions → End session
2. **User Journey**: Enter PIN → Grant camera access → Stream video to admin → Receive visual annotations → Complete session

### Technical Status
- **Server**: Express.js running on port 5000 with HTTP and WebSocket support
- **Frontend**: React with TypeScript, built with Vite for development and production
- **Database**: In-memory storage with PostgreSQL schema ready for production scaling
- **Real-time Communication**: WebSocket connections established successfully with automatic reconnection
- **Video Streaming**: WebRTC configuration with STUN servers for NAT traversal