import { createDialogController } from '@/components/ui/dialog';

export const quickOpenDialog = createDialogController();
export const textSearchDialog = createDialogController();

export const quickOpenOperations = {
  toggle() {
    textSearchDialog.close();
    quickOpenDialog.toggle();
  },
  close() {
    quickOpenDialog.close();
  },
};

export const textSearchOperations = {
  toggle() {
    quickOpenDialog.close();
    textSearchDialog.toggle();
  },
  close() {
    textSearchDialog.close();
  },
};
