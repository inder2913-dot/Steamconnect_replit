# Quick Teams App Import Guide

## Step 1: Download the Teams App Package

1. Download the file: `IT-Support-Teams-App.zip` from your project root directory
2. Keep this ZIP file - you'll upload it directly to Teams

## Step 2: Import into Microsoft Teams

### Method 1: Teams Desktop/Web App
1. Open Microsoft Teams
2. Click **Apps** in the left sidebar
3. Click **Manage your apps** 
4. Click **Upload an app** (top-right)
5. Select **Upload a custom app**
6. Choose the `AugVue-Teams-App.zip` file
7. Click **Add** to install the app

### Method 2: Teams Admin Center (Enterprise)
1. Go to Teams Admin Center (admin.teams.microsoft.com)
2. Navigate to **Teams apps** > **Manage apps**
3. Click **Upload new app**
4. Upload the `AugVue-Teams-App.zip` file
5. Approve the app for your organization

## Step 3: Test the Bot

1. Find "AugVue Support" in your Teams apps
2. Start a conversation with the bot
3. Try these commands:
   - `start chat` - Begin support session
   - `help` - Show available commands
   - `status` - Check connection status

## Important Notes

⚠️ **Before the bot works, you need to:**
1. Set up Azure Bot Framework registration
2. Configure environment variables in your Replit:
   - `MICROSOFT_APP_ID`
   - `MICROSOFT_APP_PASSWORD` 
3. Enable the Teams integration in your server code

📋 **Complete setup instructions:** See `TEAMS_SETUP_GUIDE.md` for full Azure configuration

## What You'll See

- **Users in Teams**: Can chat directly with the bot using commands
- **Agents in Web Portal**: See Teams users in the same chat interface
- **Bidirectional Chat**: Messages flow between Teams and web agents seamlessly

The Teams app package is ready to import - follow the steps above to get started!