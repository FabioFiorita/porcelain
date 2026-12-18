import { useLocalSearchParams } from 'expo-router';
import {
  ChangesPageScreen,
  reviewComparison,
} from '../../../features/workspace/index';

function ReviewChangesRoute() {
  const params = useLocalSearchParams<{
    workspace?: string;
    comparison?: string;
    walkthrough?: string;
    files?: string;
    base?: string;
  }>();
  return (
    <ChangesPageScreen
      workspaceKey={params.workspace}
      comparison={reviewComparison(params.comparison, params.base)}
      walkthrough={params.walkthrough === 'true'}
      codeOnly={params.files === 'code'}
    />
  );
}

export { ReviewChangesRoute as default };
