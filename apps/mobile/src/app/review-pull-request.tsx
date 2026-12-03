import { useLocalSearchParams, useRouter } from 'expo-router';
import { ReviewPullRequestSheet } from '../features/projects';

export default function ReviewPullRequestRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    environmentId?: string;
    projectId?: string;
  }>();
  return (
    <ReviewPullRequestSheet
      environmentId={params.environmentId}
      projectId={params.projectId}
      onClose={() => router.back()}
    />
  );
}
