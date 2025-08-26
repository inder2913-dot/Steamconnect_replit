# AugVue Teams Integration

This directory contains the Microsoft Teams app components for AugVue Support chat system.

## Files Overview

- `manifest.json` - Teams app manifest defining capabilities and metadata
- `teams-bot.ts` - Main bot logic handling Teams interactions
- `icon-color.png` - Color icon for Teams app store (192x192)
- `icon-outline.png` - Outline icon for Teams UI (32x32)

## Bot Capabilities

### User Commands
- `start chat` - Initiate new support session
- `status` - Check current chat status
- `end chat` - Close active session  
- `help` - Display available commands

### Agent Integration
- Bidirectional messaging between Teams and web agents
- Rich adaptive cards for better user experience
- Session state management across platforms
- Real-time notifications and updates

## Architecture

```
Teams User → Teams Bot → Socket.IO → Agent Portal
     ↑                                      ↓
     ← ← ← Chat Database ← ← ← ← ← ← ← ← ← ← ←
```

1. **Teams User** sends message to bot
2. **Teams Bot** processes and stores in database
3. **Socket.IO** broadcasts to connected agents
4. **Agent** responds via web portal
5. **Response** routed back to Teams user

## Development Notes

- Bot uses Bot Framework SDK v4
- Adaptive Cards for rich UI components
- Conversation state managed in memory
- Database integration for persistent chat history
- Error handling and fallback responses

## Deployment

See `../TEAMS_SETUP_GUIDE.md` for complete setup instructions.

## Customization

To customize bot behavior:

1. **Messages**: Edit response templates in `teams-bot.ts`
2. **Cards**: Modify adaptive card schemas for different layouts
3. **Commands**: Add new command handlers in the message processing logic
4. **Integration**: Extend chat routes for additional Teams-specific features

## Testing

1. Use Bot Framework Emulator for local testing
2. Deploy to Azure for Teams integration testing  
3. Test with real Teams tenant and users
4. Verify agent portal integration works correctly