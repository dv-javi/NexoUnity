import { TitleBar } from "@/components/layout/TitleBar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FolderOpen, Terminal as TerminalIcon, MessageSquare } from "lucide-react";

export function WorkspacePage() {
  return (
    <div className="flex flex-col h-full bg-background">
      <TitleBar>
        <div className="flex items-center justify-between w-full titlebar-no-drag">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-text-primary">Workspace</span>
            <Badge variant="outline">No project open</Badge>
          </div>
          <Button size="sm" variant="secondary" className="gap-1.5">
            <FolderOpen size={13} />
            Open Project
          </Button>
        </div>
      </TitleBar>

      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-4 max-w-sm">
          <div className="w-12 h-12 rounded-xl bg-background-elevated border border-border flex items-center justify-center mx-auto">
            <MessageSquare size={20} className="text-text-disabled" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-md font-medium text-text-primary">No workspace open</h2>
            <p className="text-sm text-text-tertiary">
              Open a project folder to start a session with an AI agent.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <Button variant="default" size="sm" className="gap-1.5">
              <FolderOpen size={13} />
              Open Folder
            </Button>
            <Button variant="secondary" size="sm" className="gap-1.5">
              <TerminalIcon size={13} />
              Open Terminal
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
