export function CameraView() {
  return <div role="img" aria-label="Camera" />;
}

export const Camera = {
  getCameraPermissionsAsync: () =>
    Promise.resolve({
      granted: false,
      canAskAgain: true,
      status: 'undetermined',
    }),
  requestCameraPermissionsAsync: () =>
    Promise.resolve({ granted: false, canAskAgain: false, status: 'denied' }),
};
