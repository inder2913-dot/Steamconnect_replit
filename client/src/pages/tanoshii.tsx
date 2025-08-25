import React from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Video, 
  MessageSquare, 
  Bot, 
  Ticket, 
  Monitor, 
  Settings, 
  Users, 
  BarChart3,
  Shield,
  Zap,
  ArrowRight,
  ExternalLink,
  Headphones,
  Cloud,
  Lock,
  Activity
} from 'lucide-react';
import { Link } from 'wouter';

const TanoshiiPlatform: React.FC = () => {
  const modules = [
    {
      id: 'augvue',
      title: 'AugVue',
      description: 'Remote assistance and screen sharing platform with real-time collaboration',
      icon: Video,
      status: 'active',
      route: '/',
      features: ['Real-time video streaming', 'Live annotations', 'Remote desktop control', 'Session management'],
      color: 'bg-blue-500'
    },
    {
      id: 'chat',
      title: 'Chat Channels',
      description: 'Multi-channel chat system with agent broadcasting and ITSM integration',
      icon: MessageSquare,
      status: 'active',
      route: '/chat',
      features: ['Multi-group chat management', 'Agent broadcasting system', 'File sharing capabilities', 'ITSM integration'],
      color: 'bg-green-500'
    },
    {
      id: 'chatbot',
      title: 'AI Chatbot',
      description: 'Intelligent virtual assistant for customer support and internal help',
      icon: Bot,
      status: 'coming-soon',
      route: '/tanoshii/chatbot',
      features: ['Natural language processing', 'Knowledge base integration', 'Multi-language support', 'Analytics dashboard'],
      color: 'bg-purple-500'
    },
    {
      id: 'ticketing',
      title: 'Ticketing System',
      description: 'Comprehensive IT service management and issue tracking platform',
      icon: Ticket,
      status: 'coming-soon',
      route: '/tanoshii/ticketing',
      features: ['Ticket lifecycle management', 'SLA tracking', 'Automated routing', 'Priority management'],
      color: 'bg-orange-500'
    },
    {
      id: 'dex',
      title: 'DEX Platform',
      description: 'Digital Employee Experience platform for workforce productivity',
      icon: Monitor,
      status: 'coming-soon',
      route: '/tanoshii/dex',
      features: ['Employee sentiment tracking', 'App usage analytics', 'Performance insights', 'Wellness monitoring'],
      color: 'bg-teal-500'
    },
    {
      id: 'automation',
      title: 'Remote Automations',
      description: 'Endpoint management and automation for IT operations',
      icon: Zap,
      status: 'coming-soon',
      route: '/tanoshii/automation',
      features: ['Script deployment', 'Patch management', 'Configuration management', 'Compliance monitoring'],
      color: 'bg-red-500'
    }
  ];

  const stats = [
    { label: 'Active Sessions', value: '24', icon: Activity },
    { label: 'Connected Devices', value: '1,247', icon: Monitor },
    { label: 'Support Tickets', value: '89', icon: Ticket },
    { label: 'Automation Jobs', value: '156', icon: Zap }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg flex items-center justify-center">
                  <Shield className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Tanoshii</h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Enterprise Support Platform</p>
                </div>
              </div>
              <Badge variant="secondary" className="ml-4">
                Powered by Hexaware
              </Badge>
            </div>
            <div className="flex items-center space-x-4">
              <Link href="/chat/agent">
                <Button variant="outline" size="sm">
                  <Headphones className="w-4 h-4 mr-2" />
                  Agent Portal
                </Button>
              </Link>
              <Button variant="outline" size="sm">
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </Button>
              <Link href="/admin">
                <Button variant="outline" size="sm">
                  <Users className="w-4 h-4 mr-2" />
                  Admin
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Dashboard */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {stats.map((stat, index) => (
            <Card key={index} className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{stat.label}</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">{stat.value}</p>
                  </div>
                  <stat.icon className="w-8 h-8 text-slate-400" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Main Content */}
        <Tabs defaultValue="modules" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="modules">Platform Modules</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
            <TabsTrigger value="integrations">Integrations</TabsTrigger>
          </TabsList>

          <TabsContent value="modules" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {modules.map((module) => (
                <Card key={module.id} className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:shadow-lg transition-shadow">
                  <CardHeader className="pb-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className={`w-10 h-10 ${module.color} rounded-lg flex items-center justify-center`}>
                          <module.icon className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <CardTitle className="text-lg text-slate-900 dark:text-white">{module.title}</CardTitle>
                          <Badge 
                            variant={module.status === 'active' ? 'default' : 'secondary'}
                            className="mt-1"
                          >
                            {module.status === 'active' ? 'Active' : 'Coming Soon'}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <CardDescription className="text-slate-600 dark:text-slate-400 mt-2">
                      {module.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="space-y-4">
                      <div>
                        <h4 className="text-sm font-medium text-slate-900 dark:text-white mb-2">Key Features</h4>
                        <ul className="space-y-1">
                          {module.features.map((feature, index) => (
                            <li key={index} className="text-sm text-slate-600 dark:text-slate-400 flex items-center">
                              <div className="w-1 h-1 bg-slate-400 rounded-full mr-2"></div>
                              {feature}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="pt-2">
                        {module.status === 'active' ? (
                          <Link href={module.route}>
                            <Button className="w-full" size="sm">
                              Launch {module.title}
                              <ArrowRight className="w-4 h-4 ml-2" />
                            </Button>
                          </Link>
                        ) : (
                          <Button className="w-full" variant="outline" size="sm" disabled>
                            Available Soon
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="space-y-6">
            <Card className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
              <CardHeader>
                <CardTitle className="flex items-center text-slate-900 dark:text-white">
                  <BarChart3 className="w-5 h-5 mr-2" />
                  Platform Analytics
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Comprehensive insights into platform usage and performance
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-medium text-slate-900 dark:text-white">Usage Statistics</h4>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 dark:text-slate-400">AugVue Sessions Today</span>
                        <span className="font-medium text-slate-900 dark:text-white">47</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 dark:text-slate-400">Average Session Duration</span>
                        <span className="font-medium text-slate-900 dark:text-white">12m 34s</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 dark:text-slate-400">User Satisfaction</span>
                        <span className="font-medium text-slate-900 dark:text-white">94.7%</span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-medium text-slate-900 dark:text-white">System Health</h4>
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 dark:text-slate-400">Platform Uptime</span>
                        <span className="font-medium text-green-600">99.9%</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 dark:text-slate-400">Average Response Time</span>
                        <span className="font-medium text-slate-900 dark:text-white">142ms</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-600 dark:text-slate-400">Error Rate</span>
                        <span className="font-medium text-green-600">0.02%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="integrations" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                <CardHeader>
                  <CardTitle className="flex items-center text-slate-900 dark:text-white">
                    <Cloud className="w-5 h-5 mr-2" />
                    Cloud Integrations
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Connect with your existing cloud infrastructure
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-blue-500 rounded flex items-center justify-center">
                          <span className="text-white text-xs font-bold">AD</span>
                        </div>
                        <span className="font-medium text-slate-900 dark:text-white">Azure Active Directory</span>
                      </div>
                      <Badge variant="default">Connected</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-orange-500 rounded flex items-center justify-center">
                          <span className="text-white text-xs font-bold">O365</span>
                        </div>
                        <span className="font-medium text-slate-900 dark:text-white">Office 365</span>
                      </div>
                      <Badge variant="secondary">Available</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-green-500 rounded flex items-center justify-center">
                          <span className="text-white text-xs font-bold">AWS</span>
                        </div>
                        <span className="font-medium text-slate-900 dark:text-white">Amazon Web Services</span>
                      </div>
                      <Badge variant="secondary">Available</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                <CardHeader>
                  <CardTitle className="flex items-center text-slate-900 dark:text-white">
                    <Lock className="w-5 h-5 mr-2" />
                    Security & Compliance
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Enterprise-grade security features
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600 dark:text-slate-400">End-to-End Encryption</span>
                      <Badge variant="default">Enabled</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600 dark:text-slate-400">SAML 2.0 SSO</span>
                      <Badge variant="default">Enabled</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600 dark:text-slate-400">SOC 2 Compliance</span>
                      <Badge variant="default">Certified</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600 dark:text-slate-400">GDPR Compliance</span>
                      <Badge variant="default">Certified</Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600 dark:text-slate-400">Multi-Factor Auth</span>
                      <Badge variant="default">Enabled</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Footer */}
        <div className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-700">
          <div className="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
            <div className="flex items-center space-x-2 text-sm text-slate-600 dark:text-slate-400">
              <span>© 2025 Hexaware Technologies</span>
              <span>•</span>
              <span>Tanoshii Enterprise Platform</span>
            </div>
            <div className="flex items-center space-x-4">
              <Button variant="ghost" size="sm">
                <Headphones className="w-4 h-4 mr-2" />
                Support
              </Button>
              <Button variant="ghost" size="sm">
                <ExternalLink className="w-4 h-4 mr-2" />
                Documentation
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TanoshiiPlatform;