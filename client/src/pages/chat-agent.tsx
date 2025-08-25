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
  MessageSquare, 
  Users, 
  Clock, 
  User, 
  Send, 
  Paperclip, 
  CheckCircle2, 
  AlertCircle, 
  Star,
  ArrowRight,
  ExternalLink,
  FileText,
  Image,
  Video,
  Download,
  UserCheck,
  Settings,
  Filter,
  Search,
  RefreshCw,
  Zap,
  X
} from 'lucide-react';
import type { Chat, ChatMessage, ChatGroup, CannedMessage } from '@shared/schema';

// Mock agent data - in real app this would come from auth
const MOCK_AGENT = {
  id: 'agent-123',
  name: 'Support Agent',
  email: 'agent@company.com'
};

const ChatAgentPortal: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Agent state
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messageText, setMessageText] = useState<string>('');
  const [socket, setSocket] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [searchTerm, setSearchTerm] = useState<string>('');
  
  // File upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingFile, setUploadingFile] = useState<boolean>(false);
  
  // ITSM Integration state
  const [showItsmDialog, setShowItsmDialog] = useState<boolean>(false);
  const [ticketId, setTicketId] = useState<string>('');
  const [priority, setPriority] = useState<string>('medium');
  
  // Socket connection and event handlers
  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);
    
    newSocket.on('connect', () => {
      console.log('Agent connected to chat server');
      setIsConnected(true);
    });
    
    newSocket.on('disconnect', () => {
      console.log('Agent disconnected from chat server');
      setIsConnected(false);
    });
    
    // Listen for new chats broadcast to all agents
    newSocket.on('new-chat-broadcast', (chat: Chat) => {
      console.log('New chat received via broadcast:', chat);
      toast({
        title: "New Chat Request",
        description: `${chat.userName} needs help with "${chat.subject}"`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/chat/agent'] });
    });
    
    // Listen for new chats assigned to this agent
    newSocket.on(`new-chat-${MOCK_AGENT.id}`, (chat: Chat) => {
      console.log('New chat received:', chat);
      toast({
        title: "New Chat Request", 
        description: `${chat.userName} needs help with "${chat.subject}"`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/chat/agent'] });
    });
    
    // Listen for new messages in current chat
    newSocket.on('new-message-' + selectedChat?.id, (message: ChatMessage) => {
      setChatMessages(prev => [...prev, message]);
      
      // Show notification for user messages
      if (message.senderType === 'user') {
        toast({
          title: "New Message",
          description: `${message.senderName}: ${message.content.substring(0, 50)}...`,
        });
      }
      
      // Auto-scroll to bottom
      setTimeout(() => {
        const messagesContainer = document.getElementById('agent-messages-container');
        if (messagesContainer) {
          messagesContainer.scrollTop = messagesContainer.scrollHeight;
        }
      }, 100);
    });
    
    // Listen for user messages globally
    newSocket.on(`user-message-${MOCK_AGENT.id}`, (data: any) => {
      if (data.chatId !== selectedChat?.id) {
        toast({
          title: "New Message",
          description: `${data.message.senderName} sent a message`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/chat/agent'] });
    });
    
    // Listen for general user messages broadcast
    newSocket.on('user-message-broadcast', (data: any) => {
      if (data.chatId !== selectedChat?.id) {
        toast({
          title: "New Message",
          description: `${data.message.senderName} sent a message`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/chat/agent'] });
    });

    // Listen for chat closure (when user closes the chat)
    newSocket.on('chat-closed-' + selectedChat?.id, (data: any) => {
      toast({
        title: "Chat Ended",
        description: data.closedBy === 'user' ? "The user has ended this chat session." : "Chat session has been ended.",
      });
      
      // Clean up and return to chat list
      setSelectedChat(null);
      setChatMessages([]);
      queryClient.invalidateQueries({ queryKey: ['/api/chat/agent'] });
    });
    
    return () => {
      newSocket.disconnect();
    };
  }, [selectedChat?.id, toast, queryClient]);
  
  // Fetch agent's groups
  const { data: agentGroups = [] } = useQuery<ChatGroup[]>({
    queryKey: ['/api/chat/agent', MOCK_AGENT.id, 'groups']
  });
  
  // Fetch chats for agent
  const { data: chats = [], refetch: refetchChats } = useQuery<Chat[]>({
    queryKey: ['/api/chat/agent', MOCK_AGENT.id, 'chats'],
    refetchInterval: 5000 // Refresh every 5 seconds
  });
  
  // Fetch canned messages for selected group
  const { data: cannedMessages = [] } = useQuery<CannedMessage[]>({
    queryKey: ['/api/chat/groups', selectedGroup, 'canned-messages'],
    enabled: selectedGroup !== 'all'
  });
  
  // Load chat messages when chat is selected
  useEffect(() => {
    if (selectedChat) {
      const loadMessages = async () => {
        try {
          const response = await fetch(`/api/chat/${selectedChat.id}`);
          const chatData = await response.json();
          setChatMessages(chatData.messages || []);
        } catch (error) {
          console.error('Failed to load chat messages:', error);
        }
      };
      loadMessages();
    }
  }, [selectedChat]);
  
  // Assign chat to agent
  const assignChatMutation = useMutation({
    mutationFn: async (chatId: string) => {
      const response = await fetch(`/api/chat/${chatId}/assign`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ agentId: MOCK_AGENT.id }),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      return response.json();
    },
    onSuccess: (data, chatId) => {
      toast({
        title: "Chat Assigned",
        description: "You have been assigned to this chat.",
      });
      refetchChats();
      
      // Auto-select the assigned chat
      const assignedChat = chats?.find(c => c.id === chatId);
      if (assignedChat) {
        setSelectedChat(assignedChat);
      }
    },
    onError: (error: any) => {
      console.error('Assignment error:', error);
      toast({
        title: "Assignment Failed",
        description: error.message || "Could not assign chat. Please try again.",
        variant: "destructive"
      });
    }
  });
  
  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: async (messageData: any) => {
      const response = await fetch(`/api/chat/${selectedChat?.id}/messages`, {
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
    mutationFn: async (chatId: string) => {
      const response = await fetch(`/api/chat/${chatId}/close`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ closedBy: 'agent' }),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`);
      }
      
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Chat Closed",
        description: "The chat has been closed successfully.",
      });
      refetchChats();
      setSelectedChat(null); // Clear selection after closing
    },
    onError: (error: any) => {
      console.error('Close chat error:', error);
      toast({
        title: "Close Failed",
        description: error.message || "Could not close chat. Please try again.",
        variant: "destructive"
      });
    }
  });
  
  // Update chat status
  const updateStatusMutation = useMutation({
    mutationFn: async ({ chatId, status }: { chatId: string, status: string }) => {
      const response = await fetch(`/api/chat/${chatId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Status Updated",
        description: "Chat status has been updated.",
      });
      refetchChats();
    }
  });
  
  // Move chat to different group
  const moveChatMutation = useMutation({
    mutationFn: async ({ chatId, groupId }: { chatId: string, groupId: string }) => {
      const response = await fetch(`/api/chat/${chatId}/move`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ groupId }),
      });
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Chat Moved",
        description: "Chat has been moved to a different group.",
      });
      refetchChats();
    }
  });
  
  // File upload mutation
  const uploadFileMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch(`/api/chat/${selectedChat?.id}/upload`, {
        method: 'POST',
        body: formData,
      });
      return response.json();
    },
    onSuccess: () => {
      setUploadingFile(false);
      toast({
        title: "File Shared",
        description: "File has been shared with the user.",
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
  
  // ITSM Integration
  const updateItsmMutation = useMutation({
    mutationFn: async (itsmData: any) => {
      const response = await fetch(`/api/chat/${selectedChat?.id}/itsm`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(itsmData),
      });
      return response.json();
    },
    onSuccess: () => {
      setShowItsmDialog(false);
      toast({
        title: "ITSM Updated",
        description: "ITSM integration has been updated.",
      });
    }
  });
  
  const handleSendMessage = () => {
    if (!messageText.trim()) return;
    
    sendMessageMutation.mutate({
      senderId: MOCK_AGENT.id,
      senderType: 'agent',
      senderName: MOCK_AGENT.name,
      content: messageText,
      messageType: 'text'
    });
  };
  
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    setUploadingFile(true);
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('uploadedBy', MOCK_AGENT.id);
    formData.append('uploadedByType', 'agent');
    
    uploadFileMutation.mutate(formData);
  };
  
  const handleCannedMessage = (message: CannedMessage) => {
    setMessageText(message.content);
  };
  
  const handleItsmUpdate = () => {
    updateItsmMutation.mutate({
      ticketId,
      priority,
      metadata: {
        ticketId,
        ticketUrl: `https://itsm.company.com/tickets/${ticketId}`,
        lastUpdated: new Date().toISOString()
      }
    });
  };
  
  const formatTime = (dateString: string | Date) => {
    const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
    return date.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };
  
  const getFileIcon = (mimeType: string) => {
    if (mimeType?.startsWith('image/')) return <Image className="w-4 h-4" />;
    if (mimeType?.startsWith('video/')) return <Video className="w-4 h-4" />;
    return <FileText className="w-4 h-4" />;
  };
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-green-500';
      case 'in_progress': return 'bg-blue-500';
      case 'resolved': return 'bg-purple-500';
      case 'closed': return 'bg-gray-500';
      default: return 'bg-gray-400';
    }
  };
  
  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'text-red-600 bg-red-50';
      case 'high': return 'text-orange-600 bg-orange-50';
      case 'medium': return 'text-blue-600 bg-blue-50';
      case 'low': return 'text-green-600 bg-green-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };
  
  // Filter chats
  const filteredChats = chats.filter(chat => {
    const matchesGroup = selectedGroup === 'all' || chat.groupId === selectedGroup;
    const matchesStatus = statusFilter === 'all' || chat.status === statusFilter;
    const matchesSearch = searchTerm === '' || 
      chat.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      chat.userName?.toLowerCase().includes(searchTerm.toLowerCase());
    
    return matchesGroup && matchesStatus && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      <div className="flex h-screen">
        {/* Sidebar - Chat List */}
        <div className="w-96 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-700">
            <div className="flex justify-between items-center mb-4">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                Agent Portal
              </h1>
              <div className="flex items-center space-x-2">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetchChats()}
                  data-testid="button-refresh-chats"
                >
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
            </div>
            
            {/* Filters */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  placeholder="Search chats..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                  data-testid="input-search-chats"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                <Select value={selectedGroup} onValueChange={setSelectedGroup}>
                  <SelectTrigger data-testid="select-group-filter">
                    <SelectValue placeholder="All Groups" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Groups</SelectItem>
                    {agentGroups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        {group.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger data-testid="select-status-filter">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          
          {/* Chat List */}
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-2">
              {filteredChats.map((chat) => (
                <Card 
                  key={chat.id} 
                  className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-700 ${
                    selectedChat?.id === chat.id ? 'ring-2 ring-blue-500' : ''
                  }`}
                  onClick={() => setSelectedChat(chat)}
                  data-testid={`card-chat-${chat.id}`}
                >
                  <CardContent className="p-3">
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center space-x-2">
                        <div className={`w-2 h-2 rounded-full ${getStatusColor(chat.status)}`}></div>
                        <span className="text-sm font-medium text-slate-900 dark:text-white">
                          {chat.userName}
                        </span>
                      </div>
                      <Badge className={`text-xs ${getPriorityColor(chat.priority || 'medium')}`}>
                        {chat.priority}
                      </Badge>
                    </div>
                    
                    <h4 className="text-sm font-medium text-slate-900 dark:text-white mb-1 line-clamp-1">
                      {chat.subject}
                    </h4>
                    
                    <div className="flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
                      <span>Support</span>
                      <span>{formatTime(chat.lastMessageAt || chat.createdAt || new Date().toISOString())}</span>
                    </div>
                    
                    {chat.status === 'open' && (
                      <Button
                        size="sm"
                        className="w-full mt-2"
                        onClick={(e) => {
                          e.stopPropagation();
                          assignChatMutation.mutate(chat.id);
                        }}
                        disabled={assignChatMutation.isPending}
                        data-testid={`button-assign-chat-${chat.id}`}
                      >
                        <UserCheck className="w-3 h-3 mr-1" />
                        {assignChatMutation.isPending ? 'Taking...' : 'Take Chat'}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
              
              {filteredChats.length === 0 && (
                <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                  <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>No chats found</p>
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Main Chat Area */}
        <div className="flex-1 flex flex-col">
          {selectedChat ? (
            <>
              {/* Chat Header */}
              <div className="bg-white dark:bg-slate-800 shadow-sm border-b border-slate-200 dark:border-slate-700 p-4">
                <div className="flex justify-between items-center">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      {selectedChat.subject}
                    </h2>
                    <div className="flex items-center space-x-4 mt-1">
                      <div className="flex items-center space-x-2">
                        <User className="w-4 h-4" />
                        <span className="text-sm text-slate-600 dark:text-slate-400">
                          {selectedChat.userName} ({selectedChat.userEmail})
                        </span>
                      </div>
                      <Badge variant="outline" className="text-xs">
                        Support
                      </Badge>
                      <div className={`w-2 h-2 rounded-full ${getStatusColor(selectedChat.status)}`}></div>
                      <span className="text-xs text-slate-600 dark:text-slate-400">
                        {selectedChat.status}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    {/* Close Chat Button */}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => closeChatMutation.mutate(selectedChat.id)}
                      disabled={closeChatMutation.isPending}
                      data-testid="button-close-chat"
                    >
                      <X className="w-4 h-4 mr-1" />
                      {closeChatMutation.isPending ? 'Closing...' : 'Close Chat'}
                    </Button>
                    
                    {/* ITSM Integration */}
                    <Dialog open={showItsmDialog} onOpenChange={setShowItsmDialog}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm" data-testid="button-itsm-integration">
                          <ExternalLink className="w-4 h-4 mr-1" />
                          ITSM
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>ITSM Integration</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium mb-2">Ticket ID</label>
                            <Input
                              value={ticketId}
                              onChange={(e) => setTicketId(e.target.value)}
                              placeholder="INC000123456"
                              data-testid="input-ticket-id"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium mb-2">Priority</label>
                            <Select value={priority} onValueChange={setPriority}>
                              <SelectTrigger data-testid="select-priority">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="low">Low</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="high">High</SelectItem>
                                <SelectItem value="urgent">Urgent</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button 
                            onClick={handleItsmUpdate}
                            disabled={updateItsmMutation.isPending}
                            data-testid="button-update-itsm"
                          >
                            Update ITSM
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                    
                    {/* Status Update */}
                    <Select 
                      value={selectedChat.status} 
                      onValueChange={(status) => updateStatusMutation.mutate({ chatId: selectedChat.id, status })}
                    >
                      <SelectTrigger className="w-32" data-testid="select-chat-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                    
                    {/* Move Chat */}
                    <Select onValueChange={(groupId) => moveChatMutation.mutate({ chatId: selectedChat.id, groupId })}>
                      <SelectTrigger className="w-32" data-testid="select-move-group">
                        <SelectValue placeholder="Move to..." />
                      </SelectTrigger>
                      <SelectContent>
                        {agentGroups.map((group) => (
                          <SelectItem key={group.id} value={group.id}>
                            {group.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Messages Area */}
              <div className="flex-1 flex">
                {/* Messages */}
                <div className="flex-1 flex flex-col">
                  <ScrollArea className="flex-1 p-4" id="agent-messages-container">
                    <div className="space-y-4">
                      {chatMessages.map((message) => (
                        <div 
                          key={message.id} 
                          className={`flex ${message.senderType === 'agent' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                            message.senderType === 'agent' 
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
                              {message.isCannedMessage && (
                                <Zap className="w-3 h-3 ml-1 opacity-75" />
                              )}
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
                          placeholder="Type your response..."
                          value={messageText}
                          onChange={(e) => setMessageText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMessage();
                            }
                          }}
                          className="min-h-[60px] resize-none"
                          data-testid="textarea-agent-message"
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
                          data-testid="button-attach-file-agent"
                        >
                          <Paperclip className="w-4 h-4" />
                        </Button>
                        <Button
                          onClick={handleSendMessage}
                          disabled={!messageText.trim() || sendMessageMutation.isPending}
                          size="sm"
                          data-testid="button-send-agent-message"
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Canned Messages Sidebar */}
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
                            data-testid={`card-canned-message-agent-${message.id}`}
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
            </>
          ) : (
            // No chat selected
            <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-900">
              <div className="text-center">
                <MessageSquare className="w-16 h-16 mx-auto mb-4 text-slate-400" />
                <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">
                  Select a chat to begin
                </h3>
                <p className="text-slate-600 dark:text-slate-400">
                  Choose a chat from the sidebar to start helping users
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatAgentPortal;