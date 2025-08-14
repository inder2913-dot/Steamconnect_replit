import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import CareARStream from "@/pages/carear-stream";
import SimpleStream from "@/pages/simple-stream";
import UserPortal from "@/pages/user";
import AdminPortal from "@/pages/admin";
import AgentPortal from "@/pages/agent";
import AgentTestPage from "@/pages/agent-test";
import ConnectionTestPage from "@/pages/connection-test";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={UserPortal} />
      <Route path="/admin" component={AdminPortal} />
      <Route path="/agent" component={AgentPortal} />
      <Route path="/agent-test" component={AgentTestPage} />
      <Route path="/connection-test" component={ConnectionTestPage} />
      <Route path="/carear" component={CareARStream} />
      <Route path="/simple" component={SimpleStream} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
