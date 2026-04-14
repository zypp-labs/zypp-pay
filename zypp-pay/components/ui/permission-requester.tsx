import * as React from "react";
import { Platform, Linking } from "react-native";
import * as Location from "expo-location";
import * as MediaLibrary from "expo-media-library";
import * as Contacts from "expo-contacts";
import * as Notifications from "expo-notifications";
import { getCameraPermissionsAsync, requestCameraPermissionsAsync } from "expo-camera";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "./dialog";
import { Button } from "./button";
import { Text } from "./text";
import { AlertCircle, Camera as CameraIcon, MapPin, Image, Users, Bell } from "lucide-react-native";
import { iconWithClassName } from "./lib/icons/icon-with-classname";

const AlertCircleIcon = iconWithClassName(AlertCircle);
const CameraIconStyled = iconWithClassName(CameraIcon);
const MapPinIcon = iconWithClassName(MapPin);
const ImageIcon = iconWithClassName(Image);
const UsersIcon = iconWithClassName(Users);
const BellIcon = iconWithClassName(Bell);

export type PermissionType = 
  | "camera"
  | "location" 
  | "locationForeground"
  | "mediaLibrary"
  | "contacts"
  | "notifications";

interface PermissionInfo {
  title: string;
  description: string;
  icon: React.ReactNode;
}

const permissionInfoMap: Record<PermissionType, PermissionInfo> = {
  camera: {
    title: "Camera Access",
    description: "Allow the app to take photos and record videos",
    icon: <CameraIconStyled className="h-12 w-12 text-primary" />,
  },
  location: {
    title: "Location Access",
    description: "Allow the app to access your location",
    icon: <MapPinIcon className="h-12 w-12 text-primary" />,
  },
  locationForeground: {
    title: "Location Access",
    description: "Allow the app to access your location while using the app",
    icon: <MapPinIcon className="h-12 w-12 text-primary" />,
  },
  mediaLibrary: {
    title: "Photo Library Access",
    description: "Allow the app to access your photos and videos",
    icon: <ImageIcon className="h-12 w-12 text-primary" />,
  },
  contacts: {
    title: "Contacts Access",
    description: "Allow the app to access your contacts",
    icon: <UsersIcon className="h-12 w-12 text-primary" />,
  },
  notifications: {
    title: "Notification Access",
    description: "Allow the app to send you notifications",
    icon: <BellIcon className="h-12 w-12 text-primary" />,
  },
};

interface PermissionRequesterProps {
  permission: PermissionType;
  children: (props: {
    status: "undetermined" | "granted" | "denied";
    requestPermission: () => Promise<void>;
  }) => React.ReactNode;
  onPermissionGranted?: () => void;
  onPermissionDenied?: () => void;
}

type PermissionState = "undetermined" | "granted" | "denied";

function normalizePermissionStatus(status?: string): PermissionState {
  if (status === "granted" || status === "denied") {
    return status;
  }
  return "undetermined";
}

async function getPermissionStatus(permission: PermissionType) {
  switch (permission) {
    case "camera":
      return getCameraPermissionsAsync();
    case "location":
      return Location.getBackgroundPermissionsAsync();
    case "locationForeground":
      return Location.getForegroundPermissionsAsync();
    case "mediaLibrary":
      return MediaLibrary.getPermissionsAsync();
    case "contacts":
      return Contacts.getPermissionsAsync();
    case "notifications":
      return Notifications.getPermissionsAsync();
  }
}

async function requestPermissionStatus(permission: PermissionType) {
  switch (permission) {
    case "camera":
      return requestCameraPermissionsAsync();
    case "location":
      return Location.requestBackgroundPermissionsAsync();
    case "locationForeground":
      return Location.requestForegroundPermissionsAsync();
    case "mediaLibrary":
      return MediaLibrary.requestPermissionsAsync();
    case "contacts":
      return Contacts.requestPermissionsAsync();
    case "notifications":
      return Notifications.requestPermissionsAsync();
  }
}

export function PermissionRequester({
  permission,
  children,
  onPermissionGranted,
  onPermissionDenied,
}: PermissionRequesterProps) {
  const [status, setStatus] = React.useState<PermissionState>("undetermined");
  const [showDialog, setShowDialog] = React.useState(false);
  const permissionInfo = permissionInfoMap[permission];

  const checkPermission = React.useCallback(async () => {
    try {
      const permissionStatus = await getPermissionStatus(permission);
      if (permissionStatus) {
        setStatus(normalizePermissionStatus(permissionStatus.status));
      }
    } catch (error) {
      console.error("Error checking permission:", error);
    }
  }, [permission]);

  React.useEffect(() => {
    checkPermission();
  }, [checkPermission]);

  const requestPermission = async () => {
    // On iOS, if denied, we need to open settings
    // On Android, we can try requesting again unless user selected "Don't ask again"
    if (status === "denied" && Platform.OS === "ios") {
      setShowDialog(true);
      return;
    }

    try {
      const permissionResult = await requestPermissionStatus(permission);
      if (permissionResult) {
        const newStatus = normalizePermissionStatus(permissionResult.status);
        setStatus(newStatus);
        
        if (newStatus === "granted") {
          onPermissionGranted?.();
        } else if (newStatus === "denied") {
          onPermissionDenied?.();
        }
      }
    } catch (error) {
      console.error("Error requesting permission:", error);
    }
  };

  const openSettings = () => {
    Linking.openSettings();
    setShowDialog(false);
  };

  return (
    <>
      {children({ status, requestPermission })}
      
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex-row items-center justify-center mb-4">
              <AlertCircleIcon className="h-8 w-8 text-destructive" />
            </DialogTitle>
            <DialogTitle>
              <Text variant="h4" className="text-center">Permission Required</Text>
            </DialogTitle>
            <DialogDescription>
              <Text variant="muted" className="text-center">
                {permissionInfo.title} has been denied. Please enable it in your device settings to continue.
              </Text>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2">
            <Button
              variant="outline"
              onPress={() => setShowDialog(false)}
              className="flex-1"
            >
              <Text>Cancel</Text>
            </Button>
            <Button onPress={openSettings} className="flex-1">
              <Text>Open Settings</Text>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// Convenience hook for permissions
export function usePermission(permission: PermissionType) {
  const [status, setStatus] = React.useState<PermissionState>("undetermined");

  const checkPermission = React.useCallback(async () => {
    try {
      const permissionStatus = await getPermissionStatus(permission);
      if (permissionStatus) {
        setStatus(normalizePermissionStatus(permissionStatus.status));
      }
    } catch (error) {
      console.error("Error checking permission:", error);
    }
  }, [permission]);

  React.useEffect(() => {
    checkPermission();
  }, [checkPermission]);

  const request = async () => {
    try {
      const permissionResult = await requestPermissionStatus(permission);
      if (permissionResult) {
        const newStatus = normalizePermissionStatus(permissionResult.status);
        setStatus(newStatus);
        return newStatus === "granted";
      }
      
      return false;
    } catch (error) {
      console.error("Error requesting permission:", error);
      return false;
    }
  };

  return { status, request, check: checkPermission };
}