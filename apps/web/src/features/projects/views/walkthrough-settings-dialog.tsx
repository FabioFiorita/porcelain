import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Connection } from '@/shared/workspace/connection';
import { walkthroughSettingsDialog } from '../overlays';
import { ProjectOwner } from './project-owner';
import { WalkthroughWriterForm } from '@/features/preferences/index';
export function WalkthroughSettingsDialog({
  connection,
}: {
  connection: Connection;
}) {
  return (
    <Dialog controller={walkthroughSettingsDialog}>
      {(payload) =>
        payload && (
          <ProjectOwner remote={payload.remote} connection={connection}>
            {(owner) => (
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {payload.added
                      ? `Who starts a Walkthrough for ${payload.project.name}?`
                      : `Walkthroughs for ${payload.project.name}`}
                  </DialogTitle>
                  <DialogDescription>
                    {payload.added
                      ? 'You can change this later in Walkthrough settings, in the project’s menu.'
                      : 'Use the default writer or override it for this project. This choice applies to manual and automatic walkthroughs and their answers.'}
                  </DialogDescription>
                </DialogHeader>
                <WalkthroughWriterForm
                  key={payload.project.id}
                  project={payload.project}
                  added={payload.added}
                  {...owner}
                  onSaved={() => walkthroughSettingsDialog.close()}
                />
              </DialogContent>
            )}
          </ProjectOwner>
        )
      }
    </Dialog>
  );
}
