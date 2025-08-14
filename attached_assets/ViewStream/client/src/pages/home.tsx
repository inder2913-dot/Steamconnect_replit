import { useState } from 'react';
import UserInterface from '@/components/user-interface';
import AdminInterface from '@/components/admin-interface';

export default function Home() {
  const [activeTab, setActiveTab] = useState<'user' | 'admin'>('user');

  return (
    <div className="bg-gray-50 font-inter min-h-screen">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                <i className="fas fa-video text-white text-lg"></i>
              </div>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">SecureView</h1>
                <p className="text-sm text-gray-500">Camera Sharing Platform</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="hidden md:flex items-center space-x-2 text-sm text-gray-600">
                <i className="fas fa-shield-alt text-success"></i>
                <span>Secure WebRTC</span>
              </div>
              <div className="flex bg-gray-100 rounded-lg p-1" role="tablist">
                <button 
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${
                    activeTab === 'user' 
                      ? 'bg-white text-primary shadow-sm' 
                      : 'text-gray-600 hover:text-gray-800'
                  }`}
                  onClick={() => setActiveTab('user')}
                  data-testid="tab-user"
                >
                  <i className="fas fa-user mr-2"></i>User
                </button>
                <button 
                  className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${
                    activeTab === 'admin' 
                      ? 'bg-white text-primary shadow-sm' 
                      : 'text-gray-600 hover:text-gray-800'
                  }`}
                  onClick={() => setActiveTab('admin')}
                  data-testid="tab-admin"
                >
                  <i className="fas fa-user-shield mr-2"></i>Admin
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {activeTab === 'user' ? <UserInterface /> : <AdminInterface />}
      </main>
    </div>
  );
}
