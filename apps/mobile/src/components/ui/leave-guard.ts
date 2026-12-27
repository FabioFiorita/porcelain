import { usePreventRemove } from 'expo-router';

export function useStayWhileSending(sending: boolean) {
  usePreventRemove(sending);
}
