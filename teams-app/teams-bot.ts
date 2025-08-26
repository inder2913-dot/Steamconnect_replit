import {
  TeamsActivityHandler,
  CardFactory,
  TurnContext,
  AdaptiveCardInvokeValue,
  AdaptiveCardInvokeResponse,
  MessagingExtensionAction,
  MessagingExtensionActionResponse,
  Activity,
  ChannelInfo,
  TeamsChannelAccount,
  ActivityTypes,
  ActionTypes
} from "botbuilder";
import { db } from "../server/db";
import { chats, chatMessages, chatGroups } from "../shared/schema";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";

export class TeamsBot extends TeamsActivityHandler {
  private activeChats: Map<string, string> = new Map(); // userId -> chatId
  private io: any; // Socket.IO instance

  constructor(io: any) {
    super();
    this.io = io;

    // Handle member additions
    this.onMembersAdded(async (context, next) => {
      const membersAdded = context.activity.membersAdded;
      
      if (membersAdded) {
        for (let cnt = 0; cnt < membersAdded.length; ++cnt) {
          if (membersAdded[cnt].id !== context.activity.recipient.id) {
            const welcomeCard = this.createWelcomeCard();
            await context.sendActivity({ attachments: [CardFactory.adaptiveCard(welcomeCard)] });
          }
        }
      }
      
      await next();
    });

    // Handle regular messages
    this.onMessage(async (context, next) => {
      const text = context.activity.text?.toLowerCase().trim();
      const userId = context.activity.from.id;
      const userName = context.activity.from.name || 'Teams User';
      const userEmail = context.activity.from.aadObjectId ? `${context.activity.from.aadObjectId}@teams.local` : undefined;

      switch (text) {
        case 'start chat':
        case 'start':
        case 'help me':
          await this.startChatSession(context, userId, userName, userEmail);
          break;
        case 'status':
          await this.checkChatStatus(context, userId);
          break;
        case 'end chat':
        case 'close':
          await this.endChatSession(context, userId);
          break;
        case 'help':
          await this.showHelp(context);
          break;
        default:
          await this.handleChatMessage(context, userId, userName, userEmail);
          break;
      }
      
      await next();
    });

    // Handle adaptive card actions
    this.onAdaptiveCardInvoke(async (context: TurnContext, invokeValue: AdaptiveCardInvokeValue): Promise<AdaptiveCardInvokeResponse> => {
      try {
        const action = invokeValue.action;
        const userId = context.activity.from.id;
        const userName = context.activity.from.name || 'Teams User';
        const userEmail = context.activity.from.aadObjectId ? `${context.activity.from.aadObjectId}@teams.local` : undefined;

        switch (action.verb) {
          case 'startChat':
            await this.startChatSession(context, userId, userName, userEmail);
            return { statusCode: 200, type: 'application/vnd.microsoft.activity.message', value: undefined };
          case 'endChat':
            await this.endChatSession(context, userId);
            return { statusCode: 200, type: 'application/vnd.microsoft.activity.message', value: undefined };
          case 'sendMessage':
            const message = action.data?.message;
            if (message) {
              await this.sendChatMessage(context, userId, userName, userEmail, message);
            }
            return { statusCode: 200, type: 'application/vnd.microsoft.activity.message', value: undefined };
        }

        return { statusCode: 200, type: 'application/vnd.microsoft.activity.message', value: undefined };
      } catch (error) {
        console.error('Error in adaptive card invoke:', error);
        return { statusCode: 500, type: undefined, value: undefined };
      }
    });
  }

  private createWelcomeCard() {
    return {
      type: "AdaptiveCard",
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
      version: "1.4",
      body: [
        {
          type: "Container",
          style: "emphasis",
          items: [
            {
              type: "ColumnSet",
              columns: [
                {
                  type: "Column",
                  width: "auto",
                  items: [
                    {
                      type: "Image",
                      size: "Small",
                      style: "Person",
                      url: "https://via.placeholder.com/40x40/0F4C81/FFFFFF?text=AV"
                    }
                  ]
                },
                {
                  type: "Column",
                  width: "stretch",
                  items: [
                    {
                      type: "TextBlock",
                      text: "AugVue Support",
                      weight: "Bolder",
                      size: "Medium",
                      color: "Accent"
                    },
                    {
                      type: "TextBlock",
                      text: "Enterprise Support Chat",
                      size: "Small",
                      color: "Good",
                      spacing: "None"
                    }
                  ]
                }
              ]
            }
          ]
        },
        {
          type: "TextBlock",
          text: "Welcome! I'm here to help you get connected with our support team.",
          wrap: true,
          spacing: "Medium"
        },
        {
          type: "TextBlock",
          text: "**Available Commands:**",
          weight: "Bolder",
          spacing: "Medium"
        },
        {
          type: "FactSet",
          facts: [
            {
              title: "start chat",
              value: "Begin a new support session"
            },
            {
              title: "status",
              value: "Check your current chat status"
            },
            {
              title: "end chat",
              value: "Close your current session"
            },
            {
              title: "help",
              value: "Show available commands"
            }
          ]
        }
      ],
      actions: [
        {
          type: "Action.Submit",
          title: "Start Support Chat",
          verb: "startChat",
          style: "positive"
        }
      ]
    };
  }

  private createChatStatusCard(chat: any) {
    const statusColor = chat.status === 'open' ? 'Warning' : 
                       chat.status === 'assigned' ? 'Good' : 'Default';
    
    return {
      type: "AdaptiveCard",
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
      version: "1.4",
      body: [
        {
          type: "Container",
          style: "emphasis",
          items: [
            {
              type: "TextBlock",
              text: "Chat Session Active",
              weight: "Bolder",
              size: "Medium",
              color: "Accent"
            }
          ]
        },
        {
          type: "FactSet",
          facts: [
            {
              title: "Subject",
              value: chat.subject
            },
            {
              title: "Status",
              value: chat.status.charAt(0).toUpperCase() + chat.status.slice(1)
            },
            {
              title: "Priority",
              value: chat.priority.charAt(0).toUpperCase() + chat.priority.slice(1)
            },
            {
              title: "Started",
              value: new Date(chat.createdAt).toLocaleString()
            }
          ]
        },
        {
          type: "TextBlock",
          text: chat.status === 'assigned' 
            ? "🟢 **Agent Connected** - Type your message below to continue the conversation."
            : "🟡 **Waiting for Agent** - You're in the queue. An agent will join shortly.",
          wrap: true,
          spacing: "Medium"
        }
      ],
      actions: [
        {
          type: "Action.Submit",
          title: "End Chat",
          verb: "endChat",
          style: "destructive"
        }
      ]
    };
  }

  private async startChatSession(context: TurnContext, userId: string, userName: string, userEmail?: string) {
    try {
      // Check if user already has an active chat
      const existingChatId = this.activeChats.get(userId);
      if (existingChatId) {
        const existingChat = await db.query.chats.findFirst({
          where: eq(chats.id, existingChatId)
        });
        
        if (existingChat && existingChat.status !== 'closed') {
          const statusCard = this.createChatStatusCard(existingChat);
          await context.sendActivity({ 
            attachments: [CardFactory.adaptiveCard(statusCard)]
          });
          return { statusCode: 200, type: undefined, value: undefined };
        }
      }

      // Get the default support group
      const supportGroup = await db.query.chatGroups.findFirst({
        where: eq(chatGroups.name, 'Enterprise Support')
      });

      if (!supportGroup) {
        await context.sendActivity({
          text: "❌ Support service is currently unavailable. Please try again later."
        });
        return { statusCode: 200, type: undefined, value: undefined };
      }

      // Create new chat
      const chatId = randomUUID();
      const newChat = {
        id: chatId,
        groupId: supportGroup.id,
        userId: userId,
        userEmail: userEmail,
        userName: userName,
        subject: "Teams Support Request",
        status: 'open' as const,
        priority: 'medium' as const,
        assignedAgentId: null,
        lastMessageAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          source: 'teams',
          teamsUserId: userId,
          teamsUserName: userName
        }
      };

      await db.insert(chats).values(newChat);
      this.activeChats.set(userId, chatId);

      // Notify agents via socket
      this.io.emit('new-chat', newChat);

      const statusCard = this.createChatStatusCard(newChat);
      await context.sendActivity({ 
        attachments: [CardFactory.adaptiveCard(statusCard)]
      });

      return { statusCode: 200, type: undefined, value: undefined };
    } catch (error) {
      console.error('Error starting chat session:', error);
      await context.sendActivity({
        text: "❌ There was an error starting your chat session. Please try again."
      });
      return { statusCode: 500, type: undefined, value: undefined };
    }
  }

  private async checkChatStatus(context: TurnContext, userId: string) {
    const chatId = this.activeChats.get(userId);
    
    if (!chatId) {
      await context.sendActivity({
        text: "You don't have an active chat session. Type 'start chat' to begin."
      });
      return;
    }

    try {
      const chat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId)
      });

      if (!chat || chat.status === 'closed') {
        this.activeChats.delete(userId);
        await context.sendActivity({
          text: "Your chat session has ended. Type 'start chat' to begin a new session."
        });
        return;
      }

      const statusCard = this.createChatStatusCard(chat);
      await context.sendActivity({ 
        attachments: [CardFactory.adaptiveCard(statusCard)]
      });
    } catch (error) {
      console.error('Error checking chat status:', error);
      await context.sendActivity({
        text: "❌ Error checking chat status. Please try again."
      });
    }
  }

  private async endChatSession(context: TurnContext, userId: string) {
    const chatId = this.activeChats.get(userId);
    
    if (!chatId) {
      await context.sendActivity({
        text: "You don't have an active chat session."
      });
      return { statusCode: 200, type: undefined, value: undefined };
    }

    try {
      // Update chat status to closed
      await db.update(chats)
        .set({ 
          status: 'closed',
          updatedAt: new Date()
        })
        .where(eq(chats.id, chatId));

      this.activeChats.delete(userId);

      // Notify agents via socket
      this.io.emit('chat-closed', { chatId, userId });

      await context.sendActivity({
        text: "✅ Your chat session has been ended. Thank you for using AugVue Support!\n\nType 'start chat' if you need help again."
      });

      return { statusCode: 200, type: undefined, value: undefined };
    } catch (error) {
      console.error('Error ending chat session:', error);
      await context.sendActivity({
        text: "❌ Error ending chat session. Please try again."
      });
      return { statusCode: 500, type: undefined, value: undefined };
    }
  }

  private async showHelp(context: TurnContext) {
    const helpCard = {
      type: "AdaptiveCard",
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
      version: "1.4",
      body: [
        {
          type: "Container",
          style: "emphasis",
          items: [
            {
              type: "TextBlock",
              text: "AugVue Support Commands",
              weight: "Bolder",
              size: "Medium",
              color: "Accent"
            }
          ]
        },
        {
          type: "FactSet",
          facts: [
            {
              title: "start chat",
              value: "Begin a new support session"
            },
            {
              title: "status",
              value: "Check your current chat status"
            },
            {
              title: "end chat",
              value: "Close your current session"
            },
            {
              title: "help",
              value: "Show this help message"
            }
          ]
        },
        {
          type: "TextBlock",
          text: "**During a chat session**, simply type your message and it will be sent to the support agent.",
          wrap: true,
          spacing: "Medium",
          weight: "Bolder"
        }
      ]
    };

    await context.sendActivity({ 
      attachments: [CardFactory.adaptiveCard(helpCard)]
    });
  }

  private async handleChatMessage(context: TurnContext, userId: string, userName: string, userEmail?: string) {
    const chatId = this.activeChats.get(userId);
    
    if (!chatId) {
      await context.sendActivity({
        text: "You don't have an active chat session. Type 'start chat' to begin."
      });
      return;
    }

    const messageText = context.activity.text;
    if (!messageText) return;

    try {
      // Verify chat is still active
      const chat = await db.query.chats.findFirst({
        where: eq(chats.id, chatId)
      });

      if (!chat || chat.status === 'closed') {
        this.activeChats.delete(userId);
        await context.sendActivity({
          text: "Your chat session has ended. Type 'start chat' to begin a new session."
        });
        return;
      }

      // Save message to database
      const messageId = randomUUID();
      const newMessage = {
        id: messageId,
        chatId: chatId,
        senderId: userId,
        senderName: userName,
        senderType: 'user' as const,
        content: messageText,
        messageType: 'text' as const,
        createdAt: new Date()
      };

      await db.insert(chatMessages).values(newMessage);

      // Update chat's lastMessageAt
      await db.update(chats)
        .set({ 
          lastMessageAt: new Date(),
          updatedAt: new Date()
        })
        .where(eq(chats.id, chatId));

      // Send message to agents via socket
      this.io.emit('new-message', {
        ...newMessage,
        chat: chat
      });

      // Confirm message was sent
      await context.sendActivity({
        text: "✅ Message sent to support team"
      });

    } catch (error) {
      console.error('Error handling chat message:', error);
      await context.sendActivity({
        text: "❌ Error sending message. Please try again."
      });
    }
  }

  private async sendChatMessage(context: TurnContext, userId: string, userName: string, userEmail: string | undefined, message: string) {
    await this.handleChatMessage(context, userId, userName, userEmail);
    return { statusCode: 200, type: undefined, value: undefined };
  }

  // Method to send agent message to Teams user (implemented in server)
  public async sendAgentMessage(userId: string, agentName: string, message: string, conversationReference?: any) {
    console.log(`TeamsBot: Preparing to send message to user ${userId} from agent ${agentName}: ${message}`);
  }
}