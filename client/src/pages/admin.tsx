import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/components/auth-guard';
import { 
  Users, 
  Activity, 
  Clock, 
  Shield, 
  UserPlus, 
  Edit, 
  Trash2, 
  Download, 
  Eye,
  BarChart3,
  Settings,
  Database,
  AlertTriangle,
  CheckCircle,
  XCircle
} from 'lucide-react';

interface Agent {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'agent';
  status: 'active' | 'inactive' | 'suspended';
  lastLogin?: string;
  createdAt: string;
  sessionsCount: number;
}

interface SessionReport {
  id: string;
  pin: string;
  agentId: string;
  agentName: string;
  userConnected: boolean;
  duration: number;
  startTime: string;
  endTime?: string;
  status: 'active' | 'completed' | 'cancelled';
  annotationsCount: number;
  recording?: string;
}

export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [newAgentOpen, setNewAgentOpen] = useState(false);

  // Handle SAML token from URL
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get('token');
    
    if (tokenFromUrl) {
      localStorage.setItem('agent_token', tokenFromUrl);
      
      // Verify token and store user data
      fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${tokenFromUrl}`
        }
      })
      .then(res => res.json())
      .then(data => {
        if (data.user) {
          localStorage.setItem('agent_user', JSON.stringify(data.user));
          toast({
            title: 'SAML Authentication Successful',
            description: `Welcome back, ${data.user.name}!`
          });
          // Clean up URL
          window.history.replaceState({}, document.title, window.location.pathname);
          // Force reload to update auth state
          window.location.reload();
        }
      })
      .catch(error => {
        console.error('Token verification failed:', error);
        toast({
          title: 'Authentication Error',
          description: 'Failed to verify SAML token.',
          variant: 'destructive'
        });
      });
    }
  }, [toast]);

  // Form states
  const [newAgent, setNewAgent] = useState({
    email: '',
    name: '',
    password: '',
    role: 'agent' as 'admin' | 'agent'
  });

  // Fetch agents
  const { data: agents = [], isLoading: agentsLoading } = useQuery({
    queryKey: ['/api/admin/agents'],
    queryFn: async () => {
      const response = await fetch('/api/admin/agents', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('agent_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch agents');
      return response.json();
    }
  });

  // Fetch session reports
  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['/api/admin/sessions'],
    queryFn: async () => {
      const response = await fetch('/api/admin/sessions', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('agent_token')}`
        }
      });
      if (!response.ok) throw new Error('Failed to fetch sessions');
      return response.json();
    }
  });

  // Analytics data
  const analytics = {
    totalAgents: agents.length,
    activeAgents: agents.filter((a: Agent) => a.status === 'active').length,
    totalSessions: sessions.length,
    activeSessions: sessions.filter((s: SessionReport) => s.status === 'active').length,
    avgSessionDuration: sessions.length > 0 
      ? Math.round(sessions.reduce((acc: number, s: SessionReport) => acc + s.duration, 0) / sessions.length / 60)
      : 0,
    successfulSessions: sessions.filter((s: SessionReport) => s.status === 'completed').length
  };

  // Create agent mutation
  const createAgentMutation = useMutation({
    mutationFn: async (agentData: typeof newAgent) => {
      const response = await fetch('/api/admin/agents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('agent_token')}`
        },
        body: JSON.stringify(agentData)
      });
      if (!response.ok) throw new Error('Failed to create agent');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/agents'] });
      setNewAgentOpen(false);
      setNewAgent({ email: '', name: '', password: '', role: 'agent' });
      toast({ title: 'Agent Created', description: 'New agent has been created successfully' });
    },
    onError: (error: any) => {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  });

  // Update agent status mutation
  const updateAgentMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await fetch(`/api/admin/agents/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('agent_token')}`
        },
        body: JSON.stringify({ status })
      });
      if (!response.ok) throw new Error('Failed to update agent');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/agents'] });
      toast({ title: 'Agent Updated', description: 'Agent status has been updated' });
    }
  });

  const handleCreateAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgent.email || !newAgent.name || !newAgent.password) {
      toast({ title: 'Missing Fields', description: 'Please fill in all required fields', variant: 'destructive' });
      return;
    }
    createAgentMutation.mutate(newAgent);
  };

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-900 flex items-center justify-center">
        <Card className="w-96">
          <CardContent className="p-6 text-center">
            <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
            <p className="text-gray-600 mb-4">You don't have permission to access the admin dashboard.</p>
            <Button onClick={logout} variant="outline">Back to Login</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-blue-800 to-blue-900">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <div className="bg-blue-600 rounded-full p-2">
                <Shield className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">AugVue Admin Dashboard</h1>
                <p className="text-sm text-gray-600">A Hexaware Product</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">Welcome, {user?.name}</span>
              <Button onClick={logout} variant="outline" size="sm">
                Logout
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Analytics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <Users className="w-8 h-8 text-blue-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Total Agents</p>
                  <p className="text-2xl font-bold text-gray-900">{analytics.totalAgents}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <Activity className="w-8 h-8 text-green-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Active Agents</p>
                  <p className="text-2xl font-bold text-gray-900">{analytics.activeAgents}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <BarChart3 className="w-8 h-8 text-purple-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Total Sessions</p>
                  <p className="text-2xl font-bold text-gray-900">{analytics.totalSessions}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="flex items-center">
                <Clock className="w-8 h-8 text-orange-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Avg Duration</p>
                  <p className="text-2xl font-bold text-gray-900">{analytics.avgSessionDuration}m</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="agents" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="agents">Agent Management</TabsTrigger>
            <TabsTrigger value="sessions">Session Reports</TabsTrigger>
            <TabsTrigger value="system">System Settings</TabsTrigger>
          </TabsList>

          {/* Agent Management Tab */}
          <TabsContent value="agents" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle>Agent Management</CardTitle>
                  <Dialog open={newAgentOpen} onOpenChange={setNewAgentOpen}>
                    <DialogTrigger asChild>
                      <Button>
                        <UserPlus className="w-4 h-4 mr-2" />
                        Add Agent
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Create New Agent</DialogTitle>
                      </DialogHeader>
                      <form onSubmit={handleCreateAgent} className="space-y-4">
                        <div>
                          <Label htmlFor="email">Email</Label>
                          <Input
                            id="email"
                            type="email"
                            value={newAgent.email}
                            onChange={(e) => setNewAgent(prev => ({ ...prev, email: e.target.value }))}
                            placeholder="agent@hexaware.com"
                          />
                        </div>
                        <div>
                          <Label htmlFor="name">Full Name</Label>
                          <Input
                            id="name"
                            value={newAgent.name}
                            onChange={(e) => setNewAgent(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="Agent Name"
                          />
                        </div>
                        <div>
                          <Label htmlFor="password">Password</Label>
                          <Input
                            id="password"
                            type="password"
                            value={newAgent.password}
                            onChange={(e) => setNewAgent(prev => ({ ...prev, password: e.target.value }))}
                            placeholder="••••••••"
                          />
                        </div>
                        <div>
                          <Label htmlFor="role">Role</Label>
                          <Select value={newAgent.role} onValueChange={(value: 'admin' | 'agent') => setNewAgent(prev => ({ ...prev, role: value }))}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="agent">Agent</SelectItem>
                              <SelectItem value="admin">Admin</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Button type="submit" className="w-full" disabled={createAgentMutation.isPending}>
                          {createAgentMutation.isPending ? 'Creating...' : 'Create Agent'}
                        </Button>
                      </form>
                    </DialogContent>
                  </Dialog>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Sessions</TableHead>
                      <TableHead>Last Login</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {agentsLoading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          Loading agents...
                        </TableCell>
                      </TableRow>
                    ) : agents.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          No agents found
                        </TableCell>
                      </TableRow>
                    ) : (
                      agents.map((agent: Agent) => (
                        <TableRow key={agent.id}>
                          <TableCell className="font-medium">{agent.name}</TableCell>
                          <TableCell>{agent.email}</TableCell>
                          <TableCell>
                            <Badge variant={agent.role === 'admin' ? 'default' : 'secondary'}>
                              {agent.role}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                agent.status === 'active' ? 'default' :
                                agent.status === 'inactive' ? 'secondary' : 'destructive'
                              }
                            >
                              {agent.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{agent.sessionsCount}</TableCell>
                          <TableCell>{agent.lastLogin || 'Never'}</TableCell>
                          <TableCell>
                            <div className="flex space-x-2">
                              <Select
                                value={agent.status}
                                onValueChange={(status) => updateAgentMutation.mutate({ id: agent.id, status })}
                              >
                                <SelectTrigger className="w-24">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="active">Active</SelectItem>
                                  <SelectItem value="inactive">Inactive</SelectItem>
                                  <SelectItem value="suspended">Suspended</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Session Reports Tab */}
          <TabsContent value="sessions" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle>Session Reports</CardTitle>
                  <Button variant="outline">
                    <Download className="w-4 h-4 mr-2" />
                    Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>PIN</TableHead>
                      <TableHead>Agent</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Annotations</TableHead>
                      <TableHead>Start Time</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sessionsLoading ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          Loading sessions...
                        </TableCell>
                      </TableRow>
                    ) : sessions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8">
                          No sessions found
                        </TableCell>
                      </TableRow>
                    ) : (
                      sessions.slice(0, 20).map((session: SessionReport) => (
                        <TableRow key={session.id}>
                          <TableCell className="font-mono">{session.pin}</TableCell>
                          <TableCell>{session.agentName}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                session.status === 'active' ? 'default' :
                                session.status === 'completed' ? 'default' : 'destructive'
                              }
                            >
                              {session.status}
                            </Badge>
                          </TableCell>
                          <TableCell>{Math.round(session.duration / 60)}m</TableCell>
                          <TableCell>{session.annotationsCount}</TableCell>
                          <TableCell>{new Date(session.startTime).toLocaleString()}</TableCell>
                          <TableCell>
                            <div className="flex space-x-2">
                              <Button size="sm" variant="outline">
                                <Eye className="w-4 h-4" />
                              </Button>
                              {session.recording && (
                                <Button size="sm" variant="outline">
                                  <Download className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* System Settings Tab */}
          <TabsContent value="system" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>System Configuration</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label>Session Timeout (minutes)</Label>
                    <Input type="number" defaultValue="30" />
                  </div>
                  <div>
                    <Label>Maximum Active Sessions</Label>
                    <Input type="number" defaultValue="100" />
                  </div>
                  <div>
                    <Label>Recording Storage</Label>
                    <Select defaultValue="local">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="local">Local Storage</SelectItem>
                        <SelectItem value="cloud">Cloud Storage</SelectItem>
                        <SelectItem value="disabled">Disabled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button>Save Settings</Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>SAML Configuration</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label>SAML Enabled</Label>
                    <Select defaultValue="disabled">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="enabled">Enabled</SelectItem>
                        <SelectItem value="disabled">Disabled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Entity ID</Label>
                    <Input placeholder="https://your-domain.com/saml" />
                  </div>
                  <div>
                    <Label>SSO URL</Label>
                    <Input placeholder="https://login.microsoftonline.com/..." />
                  </div>
                  <Button>Configure SAML</Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}