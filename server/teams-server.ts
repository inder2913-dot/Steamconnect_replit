import * as restify from "restify";
import {
  CloudAdapter,
  ConversationState,
  MemoryStorage,
  UserState,
  createBotFrameworkAuthenticationFromConfiguration,
  TurnContext,
  Activity
} from "botbuilder";
import { TeamsBot } from "../teams-app/teams-bot";

// Configuration for Teams bot
const botFrameworkAuthentication = createBotFrameworkAuthenticationFromConfiguration(null, {
  MicrosoftAppId: process.env.MICROSOFT_APP_ID || '',
  MicrosoftAppPassword: process.env.MICROSOFT_APP_PASSWORD || '',
  MicrosoftAppType: process.env.MICROSOFT_APP_TYPE || 'MultiTenant',
  MicrosoftAppTenantId: process.env.MICROSOFT_APP_TENANT_ID || ''
});

// Create adapter
const adapter = new CloudAdapter(botFrameworkAuthentication);

// Catch-all for errors
const onTurnErrorHandler = async (context: any, error: any) => {
  console.error(`\n [onTurnError] unhandled error: ${error}`);
  console.error(error);

  // Send a trace activity, which will be displayed in Bot Framework Emulator
  await context.sendTraceActivity(
    'OnTurnError Trace',
    `${error}`,
    'https://www.botframework.com/schemas/error',
    'TurnError'
  );

  // Send a message to the user
  await context.sendActivity('The bot encountered an error or bug.');
  await context.sendActivity('To continue to run this bot, please fix the bot source code.');

  // Clear out state
  await conversationState.delete(context);
};

// Set the onTurnError for the singleton CloudAdapter
adapter.onTurnError = onTurnErrorHandler;

// Create conversation and user state with in-memory storage provider
const memoryStorage = new MemoryStorage();
const conversationState = new ConversationState(memoryStorage);
const userState = new UserState(memoryStorage);

// Teams bot class that will store conversation references
class TeamsConversationBot extends TeamsBot {
  private conversationReferences: Map<string, any> = new Map();
  public conversationState: ConversationState;
  public userState: UserState;

  constructor(io: any, conversationState: ConversationState, userState: UserState) {
    super(io);
    
    this.conversationState = conversationState;
    this.userState = userState;

    // Override to store conversation references
    const originalOnMessage = this.onMessage;
    this.onMessage(async (context, next) => {
      this.addConversationReference(context.activity);
      await originalOnMessage.call(this, context, next);
    });

    const originalOnMembersAdded = this.onMembersAdded;  
    this.onMembersAdded(async (context, next) => {
      this.addConversationReference(context.activity);
      await originalOnMembersAdded.call(this, context, next);
    });
  }

  private addConversationReference(activity: Activity): void {
    const conversationReference = {
      conversation: activity.conversation,
      user: activity.from,
      bot: activity.recipient,
      serviceUrl: activity.serviceUrl,
      channelId: activity.channelId
    };
    
    this.conversationReferences.set(
      conversationReference.user.id,
      conversationReference
    );
  }

  public getConversationReference(userId: string) {
    return this.conversationReferences.get(userId);
  }

  // Override sendAgentMessage to use stored conversation reference  
  public async sendAgentMessage(userId: string, agentName: string, message: string) {
    const conversationReference = this.getConversationReference(userId);
    if (conversationReference) {
      // Use adapter to continue conversation and send message
      await adapter.continueConversationAsync(conversationReference, async (context: TurnContext) => {
        await context.sendActivity(`**${agentName}**: ${message}`);
      });
    }
  }
}

export function setupTeamsBot(io: any) {
  // Create Teams bot instance
  const teamsBot = new TeamsConversationBot(io, conversationState, userState);

  // Create HTTP server for Teams bot
  const server = restify.createServer();
  server.use(restify.plugins.bodyParser());

  // Listen for incoming requests
  server.post('/api/teams/messages', async (req, res) => {
    await adapter.process(req, res, (context) => teamsBot.run(context));
  });

  // API endpoint for agents to send messages to Teams users
  server.post('/api/teams/send-message', async (req, res) => {
    try {
      const { userId, agentName, message } = req.body;
      
      if (!userId || !agentName || !message) {
        return res.status(400).json({ 
          error: 'Missing required fields: userId, agentName, message' 
        });
      }

      await teamsBot.sendAgentMessage(userId, agentName, message);
      res.json({ success: true });
    } catch (error) {
      console.error('Error sending Teams message:', error);
      res.status(500).json({ error: 'Failed to send message' });
    }
  });

  // Health check endpoint
  server.get('/api/teams/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  return { server, teamsBot };
}

// Export types for use in other files
export { TeamsConversationBot };