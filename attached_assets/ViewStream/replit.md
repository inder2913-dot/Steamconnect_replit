# SimpleStream - Direct Video Streaming

## Overview

SimpleStream is a streamlined video streaming application that enables direct WebRTC-based video transmission between devices. The application provides a simple sender-receiver interface where one device can stream its camera feed directly to another device in real-time. Built with React, Express, and Socket.IO, the platform focuses on simplicity and reliable video transmission without complex room management.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes (August 14, 2025)

✅ **Simplified Architecture**: Removed complex room-based system and rebuilt as direct sender-receiver streaming  
✅ **WebRTC Success**: Successfully established video streaming from phone (sender) to computer (receiver)  
✅ **Real-time Signaling**: Socket.IO properly handles offer/answer exchange and ICE candidate negotiation  
✅ **User Tracking**: Added live connection counting to monitor senders and receivers

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript for type safety and modern component patterns
- **Routing**: Wouter for lightweight client-side routing
- **UI Library**: Shadcn/ui components built on Radix UI primitives for accessibility and consistency
- **Styling**: Tailwind CSS with CSS variables for theming and responsive design
- **State Management**: TanStack Query for server state management and caching
- **Build Tool**: Vite for fast development and optimized production builds

### Backend Architecture
- **Runtime**: Node.js with Express.js framework for REST API endpoints
- **Real-time Communication**: Socket.IO for WebRTC signaling and room management
- **Development Server**: Custom Vite integration for hot module replacement in development
- **Session Management**: In-memory storage with extensible interface for future database integration
- **Security**: Token-based authentication for admin access with environment variable configuration

### WebRTC Implementation
- **Peer Connection Management**: Custom React hook (useWebRTC) for handling WebRTC lifecycle
- **Signaling Server**: Socket.IO-based signaling for offer/answer exchange and ICE candidate negotiation
- **Media Handling**: Browser MediaStream API for camera access and stream management
- **STUN Server**: Google's public STUN server for NAT traversal

### Database Design
- **ORM**: Drizzle ORM with PostgreSQL dialect for type-safe database operations
- **Schema**: User authentication system with username/password fields
- **Migrations**: Drizzle Kit for database schema versioning and deployment
- **Development Storage**: In-memory storage implementation with database interface for seamless migration

### Component Architecture
- **UI Components**: Modular Shadcn/ui components with consistent styling and behavior
- **Page Structure**: Tabbed interface switching between user and admin views
- **Hooks**: Custom React hooks for WebRTC functionality, mobile detection, and toast notifications
- **Form Handling**: React Hook Form with Zod validation for type-safe form management

### Security Considerations
- **Admin Authentication**: Environment variable-based token system for admin access control
- **CORS Configuration**: Proper CORS setup for Socket.IO connections
- **Input Validation**: Zod schemas for runtime type checking and validation
- **Secure Defaults**: HTTPS-ready configuration with secure WebRTC defaults

### Development Workflow
- **Hot Reloading**: Vite development server with React Fast Refresh
- **Type Checking**: Comprehensive TypeScript configuration across client and server
- **Code Quality**: Structured imports with path aliases for better maintainability
- **Environment Management**: Separate development and production configurations

## External Dependencies

### Core Technologies
- **@neondatabase/serverless**: PostgreSQL database connection with serverless compatibility
- **drizzle-orm**: Type-safe ORM for PostgreSQL with schema validation
- **socket.io**: Real-time bidirectional communication for WebRTC signaling
- **@tanstack/react-query**: Server state management and data fetching

### UI and Styling
- **@radix-ui/***: Accessible component primitives for consistent UI behavior
- **tailwindcss**: Utility-first CSS framework for rapid styling
- **class-variance-authority**: Type-safe variant styling for component consistency
- **lucide-react**: Modern icon library with consistent design language

### Form and Validation
- **react-hook-form**: Performant form library with minimal re-renders
- **@hookform/resolvers**: Zod integration for form validation
- **zod**: Runtime type validation and schema definition

### Development Tools
- **vite**: Fast build tool with hot module replacement
- **typescript**: Static type checking for enhanced developer experience
- **@replit/vite-plugin-***: Replit-specific development enhancements