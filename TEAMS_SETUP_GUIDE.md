# Microsoft Teams App Setup Guide

This guide will help you set up the AugVue Support chat system as a Microsoft Teams app.

## Prerequisites

1. **Microsoft 365 Developer Account** or access to an organization with Teams app sideloading enabled
2. **Azure App Registration** for authentication
3. **Bot Framework Registration** for the bot service

## Step 1: Create Azure App Registration

1. Go to [Azure Portal](https://portal.azure.com)
2. Navigate to **Azure Active Directory** > **App registrations**
3. Click **New registration**
4. Configure:
   - Name: `AugVue Support Bot`
   - Supported account types: `Accounts in any organizational directory (Any Azure AD directory - Multitenant)`
   - Redirect URI: Leave blank for now
5. Click **Register**
6. Copy the **Application (client) ID** - you'll need this for `MICROSOFT_APP_ID`

## Step 2: Create Client Secret

1. In your app registration, go to **Certificates & secrets**
2. Click **New client secret**
3. Add description: `AugVue Teams Bot Secret`
4. Set expiration (recommend 24 months)
5. Click **Add**
6. Copy the **Value** (not the Secret ID) - you'll need this for `MICROSOFT_APP_PASSWORD`

## Step 3: Configure Bot Framework

1. Go to [Azure Portal](https://portal.azure.com)
2. Search for and select **Bot Services**
3. Click **Create** > **Bot Channels Registration**
4. Configure:
   - Bot handle: `augvue-support-bot` (must be unique)
   - Subscription: Your Azure subscription
   - Resource group: Create new or use existing
   - Location: Your preferred region
   - Pricing tier: F0 (Free) for testing
   - Messaging endpoint: `https://your-domain.com/api/teams/messages`
   - Microsoft App ID: Use the Application ID from Step 1
   - Microsoft App ID Type: `Multi Tenant`
5. Click **Create**

## Step 4: Add Teams Channel

1. In your Bot Service, go to **Channels**
2. Click the **Microsoft Teams** icon
3. Accept the terms of service
4. Click **Save**
5. Click **Agree** to the additional terms

## Step 5: Environment Variables

Add these environment variables to your Replit project:

```bash
# Microsoft Teams Bot Configuration
MICROSOFT_APP_ID=your-application-id-from-step-1
MICROSOFT_APP_PASSWORD=your-client-secret-from-step-2
MICROSOFT_APP_TYPE=MultiTenant
MICROSOFT_APP_TENANT_ID=your-tenant-id-optional

# Teams Bot Server Port (default: 3978)
TEAMS_BOT_PORT=3978
```

## Step 6: Update Teams Manifest

1. Edit `teams-app/manifest.json`:
   - Replace `your-app-id-here` with your Application ID
   - Replace `your-bot-id-here` with your Application ID
   - Replace `your-domain.com` with your actual domain
   - Update URLs to match your deployment

2. Create app icons:
   - `teams-app/icon-color.png` (192x192 pixels)
   - `teams-app/icon-outline.png` (32x32 pixels)

## Step 7: Package and Deploy

1. Create a ZIP file containing:
   ```
   manifest.json
   icon-color.png
   icon-outline.png
   ```

2. Upload to Teams:
   - Open Microsoft Teams
   - Go to **Apps** > **Manage your apps**
   - Click **Upload an app** > **Upload a custom app**
   - Select your ZIP file

## Step 8: Test the Integration

1. Start your Replit server
2. Ensure the Teams bot server is running on port 3978
3. In Teams, find your app and start a conversation
4. Type "start chat" to begin a support session
5. Test the integration with your web-based agent portal

## Features Available in Teams

### For Users:
- **start chat** - Begin a new support session
- **status** - Check current chat status  
- **end chat** - Close the current session
- **help** - Show available commands
- Send messages directly to support agents
- Receive agent responses with rich formatting

### For Agents (via web portal):
- See Teams users in the same chat interface
- Send messages that appear as rich cards in Teams
- Use all existing agent tools (canned messages, ITSM integration, etc.)
- View chat history and user information

## Troubleshooting

### Bot Not Responding
1. Check environment variables are set correctly
2. Verify messaging endpoint in Bot Framework matches your domain
3. Check server logs for errors
4. Ensure port 3978 is accessible

### Authentication Issues
1. Verify Application ID and secret are correct
2. Check Azure app registration permissions
3. Ensure bot is registered with correct app type

### Teams App Installation Issues
1. Verify manifest.json syntax is valid
2. Check all required icons are included
3. Ensure sideloading is enabled in your organization
4. Try uploading to a different Teams tenant

## Security Considerations

1. **Environment Variables**: Never commit secrets to version control
2. **HTTPS**: Use HTTPS for all messaging endpoints in production
3. **Validation**: Bot validates all incoming messages from Teams
4. **Rate Limiting**: Implement rate limiting for production deployment

## Production Deployment

1. **Domain**: Use a proper domain with SSL certificate
2. **Database**: Ensure persistent storage for chat history
3. **Monitoring**: Add logging and monitoring for bot interactions
4. **Backup**: Regular backup of chat data and configurations

## Next Steps

1. Customize bot responses and adaptive cards
2. Add more interactive elements (buttons, forms)
3. Integrate with your organization's SSO
4. Add support for file uploads in Teams
5. Implement proactive messaging for agent notifications

For support with Teams app development, refer to the [Microsoft Teams Platform Documentation](https://docs.microsoft.com/en-us/microsoftteams/platform/).