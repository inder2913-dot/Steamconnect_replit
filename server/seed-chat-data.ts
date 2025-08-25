import { db } from './db';
import { chatGroups, cannedMessages, chatAgents } from '@shared/schema';
import { randomUUID } from 'crypto';

// Sample data for chat system
async function seedChatData() {
  try {
    console.log('Seeding chat system data...');

    // Create sample chat groups
    const groups = await db.insert(chatGroups).values([
      {
        id: randomUUID(),
        name: 'Technical Support',
        description: 'General technical assistance and troubleshooting',
        color: '#3B82F6',
        isActive: true
      },
      {
        id: randomUUID(),
        name: 'Billing & Accounts',
        description: 'Billing inquiries and account management',
        color: '#10B981',
        isActive: true
      },
      {
        id: randomUUID(),
        name: 'Product Support',
        description: 'Product-specific questions and guidance',
        color: '#F59E0B',
        isActive: true
      },
      {
        id: randomUUID(),
        name: 'Enterprise Support',
        description: 'Priority support for enterprise customers',
        color: '#8B5CF6',
        isActive: true
      }
    ]).returning();

    console.log(`Created ${groups.length} chat groups`);

    // Create sample canned messages for each group
    const cannedMessagesData = [];
    
    // Technical Support canned messages
    const techGroupId = groups.find(g => g.name === 'Technical Support')?.id;
    if (techGroupId) {
      cannedMessagesData.push(
        {
          id: randomUUID(),
          groupId: techGroupId,
          title: 'Welcome Message',
          content: 'Hello! I\'m here to help you with your technical issue. Can you please describe the problem you\'re experiencing?',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: techGroupId,
          title: 'System Information Request',
          content: 'To better assist you, could you please provide your operating system version and browser details?',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: techGroupId,
          title: 'Troubleshooting Steps',
          content: 'Let\'s start with some basic troubleshooting steps. Have you tried refreshing the page or clearing your browser cache?',
          isActive: true
        }
      );
    }

    // Billing Support canned messages
    const billingGroupId = groups.find(g => g.name === 'Billing & Accounts')?.id;
    if (billingGroupId) {
      cannedMessagesData.push(
        {
          id: randomUUID(),
          groupId: billingGroupId,
          title: 'Billing Inquiry Welcome',
          content: 'Thank you for contacting billing support. I\'ll be happy to help you with your account or billing questions.',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: billingGroupId,
          title: 'Account Verification',
          content: 'For security purposes, can you please verify the email address associated with your account?',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: billingGroupId,
          title: 'Payment Issue Resolution',
          content: 'I understand you\'re experiencing a payment issue. Let me check your account details and help resolve this for you.',
          isActive: true
        }
      );
    }

    // Product Support canned messages
    const productGroupId = groups.find(g => g.name === 'Product Support')?.id;
    if (productGroupId) {
      cannedMessagesData.push(
        {
          id: randomUUID(),
          groupId: productGroupId,
          title: 'Product Support Welcome',
          content: 'Welcome to product support! I\'m here to help you get the most out of our products. What can I assist you with today?',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: productGroupId,
          title: 'Feature Explanation',
          content: 'I\'d be happy to explain how that feature works. Let me walk you through the steps and best practices.',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: productGroupId,
          title: 'Training Resources',
          content: 'We have excellent training materials and documentation available. Would you like me to share some relevant resources with you?',
          isActive: true
        }
      );
    }

    // Enterprise Support canned messages
    const enterpriseGroupId = groups.find(g => g.name === 'Enterprise Support')?.id;
    if (enterpriseGroupId) {
      cannedMessagesData.push(
        {
          id: randomUUID(),
          groupId: enterpriseGroupId,
          title: 'Enterprise Welcome',
          content: 'Welcome to enterprise support. As a valued enterprise customer, you have priority access to our senior support specialists.',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: enterpriseGroupId,
          title: 'Escalation Notice',
          content: 'I understand this is a critical issue for your business. I\'m escalating this to our senior technical team for immediate attention.',
          isActive: true
        },
        {
          id: randomUUID(),
          groupId: enterpriseGroupId,
          title: 'SLA Confirmation',
          content: 'As per your enterprise SLA, we will provide an initial response within 2 hours and keep you updated every 4 hours until resolution.',
          isActive: true
        }
      );
    }

    if (cannedMessagesData.length > 0) {
      await db.insert(cannedMessages).values(cannedMessagesData);
      console.log(`Created ${cannedMessagesData.length} canned messages`);
    }

    // Note: Agent assignments will be created when agents are properly set up in the users table
    console.log('Skipping agent assignments - create users first, then assign agents to groups via admin interface');

    console.log('Chat system data seeded successfully!');
    
  } catch (error) {
    console.error('Error seeding chat data:', error);
    throw error;
  }
}

// Export for use in other files or run directly
export { seedChatData };