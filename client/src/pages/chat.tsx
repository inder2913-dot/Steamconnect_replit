import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import io from 'socket.io-client';
import { 
  Send, 
  Paperclip, 
  MessageSquare, 
  User, 
  Clock, 
  Zap,
  FileText,
  Image,
  Video,
  Download,
  X
} from 'lucide-react';
import type { ChatGroup, Chat, ChatMessage, CannedMessage } from '@shared/schema';

const ChatPortal: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Chat state
  const [selectedGroup, setSelectedGroup] = useState<string>('');
  const [userName, setUserName] = useState<string>('');
  const [userEmail, setUserEmail] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [currentChat, setCurrentChat] = useState<Chat | null>(null);
  const [messageText, setMessageText] = useState<string>('');
  const [socket, setSocket] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [showStartChat, setShowStartChat] = useState<boolean>(true);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  
  // File upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFile, setUploadingFile] = useState<boolean>(false);
  
  // Socket connection
  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);
    
    newSocket.on('connect', () => {
      console.log('Connected to chat server');
      setIsConnected(true);
    });
    
    newSocket.on('disconnect', () => {
      console.log('Disconnected from chat server');
      setIsConnected(false);
    });
    
    // Listen for new messages
    newSocket.on('new-message-' + currentChat?.id, (message: ChatMessage) => {
      setChatMessages(prev => [...prev, message]);
      // Scroll to bottom
      setTimeout(() => {
        const messagesContainer = document.getElementById('messages-container');
        if (messagesContainer) {
          messagesContainer.scrollTop = messagesContainer.scrollHeight;
        }
      }, 100);
    });
    
    // Listen for chat assignment
    newSocket.on('chat-assigned-' + currentChat?.id, (data: any) => {
      toast({
        title: "Agent Assigned",
        description: `${data.agentName} has been assigned to help you.`,
      });
    });
    
    // Listen for chat status changes
    newSocket.on('chat-status-' + currentChat?.id, (data: any) => {
      if (data.status === 'resolved') {
        toast({
          title: "Chat Resolved",
          description: "Your support request has been resolved.",
        });
      }
    });

    // Listen for chat closure (when agent closes the chat)
    newSocket.on('chat-closed-' + currentChat?.id, (data: any) => {
      toast({
        title: "Chat Ended",
        description: data.closedBy === 'agent' ? "The agent has ended this chat session." : "Chat session has been ended.",
      });
      
      // Clean up and return to start screen
      handleEndChat();
    });
    
    return () => {
      newSocket.disconnect();
    };
  }, [currentChat?.id, toast]);
  
  // Fetch chat groups
  const { data: chatGroups = [] } = useQuery<ChatGroup[]>({
    queryKey: ['/api/chat/groups'],
    enabled: showStartChat
  });
  
  // Fetch canned messages for selected group
  const { data: cannedMessages = [] } = useQuery<CannedMessage[]>({
    queryKey: ['/api/chat/groups', selectedGroup, 'canned-messages'],
    enabled: !!selectedGroup
  });
  
  // Start chat mutation
  const startChatMutation = useMutation({
    mutationFn: async (chatData: any) => {
      const response = await fetch('/api/chat/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chatData),
      });
      return response.json();
    },
    onSuccess: (chat: Chat) => {
      setCurrentChat(chat);
      setChatMessages([]);
      setShowStartChat(false);
      toast({
        title: "Chat Started",
        description: "Your support request has been submitted. An agent will be with you shortly.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: "Failed to start chat. Please try again.",
        variant: "destructive",
      });
    }
  });
  
  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async (messageData: any) => {
      const response = await fetch(`/api/chat/${currentChat?.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messageData),
      });
      return response.json();
    },
    onSuccess: () => {
      setMessageText('');
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    }
  });

  // Close chat mutation
  const closeChatMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/chat/${currentChat?.id}/close`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ closedBy: 'user' }),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Chat Ended",
        description: "Your chat session has been ended successfully.",
      });
      handleEndChat();
    },
    onError: (error: any) => {
      console.error('Close chat error:', error);
      toast({
        title: "End Chat Failed",
        description: error.message || "Could not end chat. Please try again.",
        variant: "destructive"
      });
    }
  });
  
  // File upload mutation
  const uploadFileMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch(`/api/chat/${currentChat?.id}/upload`, {
        method: 'POST',
        body: formData,
      });
      return response.json();
    },
    onSuccess: () => {
      setUploadingFile(false);
      toast({
        title: "File Uploaded",
        description: "Your file has been shared successfully.",
      });
    },
    onError: (error: any) => {
      setUploadingFile(false);
      toast({
        title: "Upload Error",
        description: "Failed to upload file. Please try again.",
        variant: "destructive",
      });
    }
  });
  
  const handleStartChat = () => {
    if (!selectedGroup || !userName || !subject) {
      toast({
        title: "Missing Information",
        description: "Please fill in all required fields.",
        variant: "destructive",
      });
      return;
    }
    
    startChatMutation.mutate({
      groupId: selectedGroup,
      userId: userEmail || userName,
      userEmail: userEmail,
      userName: userName,
      subject: subject,
      priority: 'medium'
    });
  };
  
  const handleSendMessage = () => {
    if (!messageText.trim()) return;
    
    sendMessageMutation.mutate({
      senderId: userEmail || userName,
      senderType: 'user',
      senderName: userName,
      content: messageText,
      messageType: 'text'
    });
  };
  
  // Handle end chat function
  const handleEndChat = () => {
    if (socket) {
      socket.disconnect();
    }
    setCurrentChat(null);
    setChatMessages([]);
    setShowStartChat(true);
    setUserName('');
    setUserEmail('');
    setSubject('');
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setUploadingFile(true);
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploadedBy', userEmail || userName);
    formData.append('uploadedByType', 'user');
    
    uploadFileMutation.mutate(formData);
  };
  
  const handleCannedMessage = (message: CannedMessage) => {
    setMessageText(message.content);
  };
  
  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };
  
  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <Image className="w-4 h-4" />;
    if (mimeType.startsWith('video/')) return <Video className="w-4 h-4" />;
    return <FileText className="w-4 h-4" />;
  };

  // Start Chat Form
  if (showStartChat) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-900 dark:to-slate-800 p-4">
        <div className="max-w-2xl mx-auto pt-8">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">Support Chat</h1>
            <p className="text-slate-600 dark:text-slate-400">Get help from our support team</p>
            <div className="flex items-center justify-center mt-4">
              <div className={`w-2 h-2 rounded-full mr-2 ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
              <span className="text-sm text-slate-600 dark:text-slate-400">
                {isConnected ? 'Connected' : 'Connecting...'}
              </span>
            </div>
          </div>
          
          <Card className="bg-white dark:bg-slate-800 shadow-xl">
            <CardHeader>
              <CardTitle className="flex items-center text-slate-900 dark:text-white">
                <MessageSquare className="w-5 h-5 mr-2" />
                Start New Chat
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Please fill in the details below to start your support session
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* User Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Your Name *
                  </label>
                  <Input
                    placeholder="Enter your full name"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    className="w-full"
                    data-testid="input-user-name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Email Address
                  </label>
                  <Input
                    type="email"
                    placeholder="your.email@company.com"
                    value={userEmail}
                    onChange={(e) => setUserEmail(e.target.value)}
                    className="w-full"
                    data-testid="input-user-email"
                  />
                </div>
              </div>
              
              {/* Support Category */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Support Category *
                </label>
                <Select value={selectedGroup} onValueChange={setSelectedGroup}>
                  <SelectTrigger data-testid="select-support-category">
                    <SelectValue placeholder="Select a support category" />
                  </SelectTrigger>
                  <SelectContent>
                    {chatGroups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        <div className="flex items-center">
                          <div 
                            className="w-3 h-3 rounded-full mr-2" 
                            style={{ backgroundColor: group.color || '#6B7280' }}
                          ></div>
                          {group.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              {/* Subject */}
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Subject *
                </label>
                <Input
                  placeholder="Brief description of your issue"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full"
                  data-testid="input-subject"
                />
              </div>
              
              {/* Quick Templates */}
              {cannedMessages.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Quick Start Templates
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {cannedMessages.slice(0, 3).map((message) => (
                      <Button
                        key={message.id}
                        variant="outline"
                        size="sm"
                        onClick={() => setSubject(message.title)}
                        className="justify-start text-left"
                        data-testid={`button-template-${message.id}`}
                      >
                        <Zap className="w-4 h-4 mr-2" />
                        {message.title}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              
              <Button 
                onClick={handleStartChat}
                disabled={startChatMutation.isPending}
                className="w-full"
                data-testid="button-start-chat"
              >
                {startChatMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                    Starting Chat...
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Start Chat Session
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Active Chat Interface
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-900 dark:to-slate-800">
      <div className="max-w-4xl mx-auto h-screen flex flex-col">
        {/* Chat Header */}
        <div className="bg-white dark:bg-slate-800 shadow-sm border-b border-slate-200 dark:border-slate-700 p-4">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                {currentChat?.subject}
              </h1>
              <div className="flex items-center space-x-4 mt-1">
                <Badge variant="outline" className="text-xs">
                  Support
                </Badge>
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  {currentChat?.assignedAgentId ? 'Agent assigned' : 'Waiting for agent...'}
                </span>
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
              </div>
            </div>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => closeChatMutation.mutate()}
              disabled={closeChatMutation.isPending}
              data-testid="button-end-chat"
            >
              {closeChatMutation.isPending ? 'Ending...' : 'End Chat'}
            </Button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 flex">
          {/* Main Chat */}
          <div className="flex-1 flex flex-col">
            {/* Messages */}
            <ScrollArea className="flex-1 p-4" id="messages-container">
              <div className="space-y-4">
                {chatMessages.map((message) => (
                  <div 
                    key={message.id} 
                    className={`flex ${message.senderType === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                      message.senderType === 'user' 
                        ? 'bg-blue-600 text-white' 
                        : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    }`}>
                      <div className="flex items-center mb-1">
                        <User className="w-3 h-3 mr-1" />
                        <span className="text-xs font-medium">{message.senderName}</span>
                        <Clock className="w-3 h-3 ml-2 mr-1" />
                        <span className="text-xs opacity-75">
                          {formatTime(message.createdAt || new Date().toISOString())}
                        </span>
                      </div>
                      
                      {message.messageType === 'file' ? (
                        <div className="flex items-center space-x-2">
                          {getFileIcon(message.fileName || '')}
                          <span className="text-sm">{message.fileName}</span>
                          <Button size="sm" variant="ghost" className="h-6 w-6 p-0">
                            <Download className="w-3 h-3" />
                          </Button>
                        </div>
                      ) : (
                        <p className="text-sm">{message.content}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>

            {/* Message Input */}
            <div className="border-t border-slate-200 dark:border-slate-700 p-4 bg-white dark:bg-slate-800">
              <div className="flex space-x-2">
                <div className="flex-1">
                  <Textarea
                    placeholder="Type your message..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    className="min-h-[60px] resize-none"
                    data-testid="textarea-message"
                  />
                </div>
                <div className="flex flex-col space-y-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileUpload}
                    className="hidden"
                    accept="*/*"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingFile}
                    data-testid="button-attach-file"
                  >
                    <Paperclip className="w-4 h-4" />
                  </Button>
                  <Button
                    onClick={handleSendMessage}
                    disabled={!messageText.trim() || sendMessageMutation.isPending}
                    size="sm"
                    data-testid="button-send-message"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar - Canned Messages */}
          {cannedMessages.length > 0 && (
            <div className="w-80 border-l border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
              <div className="p-4 border-b border-slate-200 dark:border-slate-700">
                <h3 className="font-medium text-slate-900 dark:text-white">Quick Responses</h3>
              </div>
              <ScrollArea className="h-full p-4">
                <div className="space-y-2">
                  {cannedMessages.map((message) => (
                    <Card 
                      key={message.id} 
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                      onClick={() => handleCannedMessage(message)}
                      data-testid={`card-canned-message-${message.id}`}
                    >
                      <CardContent className="p-3">
                        <h4 className="font-medium text-sm text-slate-900 dark:text-white mb-1">
                          {message.title}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {message.content}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatPortal;