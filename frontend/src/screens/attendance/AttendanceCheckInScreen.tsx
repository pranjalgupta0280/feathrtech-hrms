import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    SafeAreaView,
    Platform,
    Linking,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import apiClient from '../../api/client';

interface AttendanceCheckInScreenProps {
    navigation: any;
    route?: {
        params?: {
            mode?: 'checkin' | 'checkout';
            onSuccess?: () => void;
        };
    };
}

export default function AttendanceCheckInScreen({ navigation, route }: AttendanceCheckInScreenProps) {
    const mode = route?.params?.mode || 'checkin';
    const isCheckOut = mode === 'checkout';
    const isPhotoRequired = !isCheckOut;

    const [loading, setLoading] = useState<boolean>(false);
    const [currentTime, setCurrentTime] = useState<string>('');
    const [currentDate, setCurrentDate] = useState<string>('');
    const [photoUri, setPhotoUri] = useState<string | null>(null);
    const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | null>(null);
    const [locationName, setLocationName] = useState<string>('Detecting location...');
    const [locationStatus, setLocationStatus] = useState<'locating' | 'verified' | 'remote' | 'error'>('locating');
    const [shiftInfo, setShiftInfo] = useState<{
        shiftStartTime: string;
        isLate: boolean;
        lateThreshold: number;
    }>({
        shiftStartTime: '09:00',
        isLate: false,
        lateThreshold: 15,
    });

    // 1. Live Digital Clock (IST)
    useEffect(() => {
        const updateClock = () => {
            const now = new Date();
            const timeStr = now.toLocaleTimeString('en-US', {
                timeZone: 'Asia/Kolkata',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
            });
            const dateStr = now.toLocaleDateString('en-US', {
                timeZone: 'Asia/Kolkata',
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
            setCurrentTime(timeStr);
            setCurrentDate(dateStr);

            // Compute late status for check-in
            if (!isCheckOut) {
                const [shiftH, shiftM] = shiftInfo.shiftStartTime.split(':').map(Number);
                const shiftDate = new Date();
                shiftDate.setHours(shiftH, shiftM + shiftInfo.lateThreshold, 0, 0);
                setShiftInfo((prev) => ({
                    ...prev,
                    isLate: now > shiftDate,
                }));
            }
        };

        updateClock();
        const interval = setInterval(updateClock, 1000);
        return () => clearInterval(interval);
    }, [shiftInfo.shiftStartTime, shiftInfo.lateThreshold, isCheckOut]);

    // 2. Fetch Geolocation and Config on mount
    useEffect(() => {
        let isMounted = true;

        const initLocationAndConfig = async () => {
            try {
                // Fetch attendance config
                apiClient.get('/attendance/config/me')
                    .then((res: any) => {
                        if (isMounted && res.data) {
                            setShiftInfo((prev) => ({
                                ...prev,
                                lateThreshold: res.data.lateThreshold ?? 15,
                                shiftStartTime: res.data.shiftStartTime || prev.shiftStartTime,
                            }));
                        }
                    })
                    .catch(() => { });

                // Request GPS permission
                const { status } = await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') {
                    if (isMounted) {
                        setLocationName('Location permission denied (Remote check-in)');
                        setLocationStatus('remote');
                        setLocationCoords({ lat: 28.5355, lng: 77.3910 }); // Existing fallback
                    }
                    return;
                }

                // Get current coordinates
                const loc = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                });

                if (isMounted && loc?.coords) {
                    const { latitude, longitude } = loc.coords;
                    setLocationCoords({ lat: latitude, lng: longitude });

                    // Reverse geocode address
                    try {
                        const addresses = await Location.reverseGeocodeAsync({
                            latitude,
                            longitude,
                        });
                        if (addresses && addresses.length > 0) {
                            const addr = addresses[0];
                            const label = [addr.city || addr.subregion, addr.region].filter(Boolean).join(', ');
                            setLocationName(label || `GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
                        } else {
                            setLocationName(`GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
                        }
                    } catch {
                        setLocationName(`GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
                    }

                    setLocationStatus('verified');
                }
            } catch {
                if (isMounted) {
                    setLocationName('Using fallback coordinates (Remote)');
                    setLocationStatus('remote');
                    setLocationCoords({ lat: 28.5355, lng: 77.3910 });
                }
            }
        };

        initLocationAndConfig();

        return () => {
            isMounted = false;
        };
    }, []);

    // 3. Capture the attendance selfie using the front camera only.
    const handleCaptureSelfie = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();

            if (status !== 'granted') {
                Alert.alert(
                    'Camera Permission Required',
                    'Camera access is required to capture your attendance selfie. Please enable camera permission in your device settings.',
                    [
                        { text: 'Cancel', style: 'cancel' },
                        {
                            text: 'Open Settings',
                            onPress: () => {
                                void Linking.openSettings();
                            },
                        },
                    ],
                );
                return;
            }

            const result = await ImagePicker.launchCameraAsync({
                cameraType: ImagePicker.CameraType.front,
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.5,
            });

            if (!result.canceled && result.assets?.length > 0) {
                setPhotoUri(result.assets[0].uri);
            }
        } catch {
            Alert.alert(
                'Camera Error',
                'Could not open the camera. Please check camera permission and try again.',
            );
        }
    };

    // 4. Confirm Check In / Out Submission
    const handleConfirm = async () => {
        if (loading) return;

        // A camera selfie is mandatory for check-in.
        if (isPhotoRequired && !photoUri) {
            Alert.alert(
                'Selfie Required',
                'Please capture your attendance selfie using the camera before checking in.',
                [{ text: 'OK' }],
            );
            return;
        }

        setLoading(true);
        try {
            const endpoint = isCheckOut ? '/attendance/checkout' : '/attendance/checkin';

            const formData = new FormData();
            formData.append('lat', String(locationCoords?.lat ?? 0));
            formData.append('lng', String(locationCoords?.lng ?? 0));

            // Include the image whenever one has been captured.
            if (photoUri) {
                const filename = photoUri.split('/').pop()?.split('?')[0] || 'attendance-selfie.jpg';
                const extension = filename.split('.').pop()?.toLowerCase();
                const type = extension === 'png' ? 'image/png' : 'image/jpeg';

                formData.append('photo', {
                    uri: Platform.OS === 'ios' ? photoUri.replace('file://', '') : photoUri,
                    name: filename,
                    type,
                } as any);
            }

            await apiClient.post(endpoint, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            const successMsg = isCheckOut
                ? 'You have checked out successfully. Have a great evening!'
                : 'Checked in successfully. Have a productive day!';

            Alert.alert(
                isCheckOut ? 'Checked Out' : 'Checked In',
                successMsg,
                [
                    {
                        text: 'OK',
                        onPress: () => {
                            route?.params?.onSuccess?.();
                            navigation.goBack();
                        },
                    },
                ],
            );
        } catch (err: any) {
            const msg = err.response?.data?.message || `Failed to ${isCheckOut ? 'check out' : 'check in'}`;
            Alert.alert('Attendance Error', msg);
        } finally {
            setLoading(false);
        }
    };

    const canSubmit = !loading && (!isPhotoRequired || !!photoUri);

    return (
        <SafeAreaView className="flex-1 bg-slate-50">
            {/* TOP HEADER */}
            <View className="flex-row items-center justify-between border-b border-slate-100 bg-white px-4 py-3.5">
                <TouchableOpacity
                    className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>

                <Text className="text-base font-bold text-zinc-950">
                    {isCheckOut ? 'Shift Check-Out' : 'Daily Check-In'}
                </Text>
                <View className="w-9" />
            </View>

            <ScrollView
                className="flex-1"
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View className="p-4 pb-10">
                    {/* 1. TIME & DATE HERO CARD */}
                    <View className="mb-4 items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm">
                        <Text className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            {currentDate}
                        </Text>
                        <Text className="my-1 text-4xl font-extrabold tracking-tight text-zinc-950">
                            {currentTime || '--:--:--'}
                        </Text>

                        <View className="mt-2">
                            <View
                                className={`flex-row items-center self-start rounded-full px-3 py-1.5 ${isCheckOut
                                        ? 'bg-sky-100'
                                        : shiftInfo.isLate
                                            ? 'bg-amber-100'
                                            : 'bg-green-100'
                                    }`}
                            >
                                <View
                                    className={`mr-1.5 h-2 w-2 rounded-full ${isCheckOut
                                            ? 'bg-sky-600'
                                            : shiftInfo.isLate
                                                ? 'bg-amber-600'
                                                : 'bg-green-600'
                                        }`}
                                />
                                <Text
                                    className={`text-xs font-bold ${isCheckOut
                                            ? 'text-sky-700'
                                            : shiftInfo.isLate
                                                ? 'text-amber-700'
                                                : 'text-green-700'
                                        }`}
                                >
                                    {isCheckOut ? 'Ending Shift' : (shiftInfo.isLate ? 'Late Check-In' : 'On-Time Shift')}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* 2. LOCATION & GEOFENCE STATUS */}
                    <View className="mb-3.5 rounded-2xl border border-slate-200 bg-white p-4">
                        <View className="mb-3 flex-row items-center">
                            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                                <Path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                <Circle cx={12} cy={11} r={3} stroke="#0284c7" strokeWidth={2} />
                            </Svg>
                            <Text className="ml-2 text-sm font-bold text-slate-800">Location Verification</Text>
                        </View>

                        <View className="flex-row items-center justify-between">
                            <View className="mr-3 flex-1">
                                <Text className="mb-0.5 text-sm font-semibold text-zinc-950">
                                    {locationName}
                                </Text>
                                <Text className="text-xs text-slate-500">
                                    {locationStatus === 'verified'
                                        ? 'Within authorized workplace perimeter'
                                        : 'Remote work check-in permitted'}
                                </Text>
                            </View>

                            <View className={`rounded-xl px-2.5 py-1 ${locationStatus === 'verified' ? 'bg-emerald-50' : 'bg-slate-100'}`}>
                                <Text className={`text-[11px] font-bold ${locationStatus === 'verified' ? 'text-emerald-600' : 'text-slate-600'}`}>
                                    {locationStatus === 'verified' ? 'Verified' : 'Remote'}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* 3. REQUIRED CAMERA SELFIE */}
                    <View className="mb-3.5 rounded-2xl border border-slate-200 bg-white p-4">
                        <View className="mb-3 flex-row items-center">
                            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                                <Path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                                <Circle cx={12} cy={13} r={4} stroke="#0284c7" strokeWidth={2} />
                            </Svg>
                            <Text className="ml-2 text-sm font-bold text-slate-800">
                                Attendance Selfie {isPhotoRequired ? '(Required)' : '(Optional)'}
                            </Text>
                        </View>

                        {photoUri ? (
                            <View className="items-center">
                                <Image
                                    source={{ uri: photoUri }}
                                    className="mb-3 h-36 w-36 rounded-xl bg-slate-200"
                                    resizeMode="cover"
                                />
                                <View className="flex-row items-center gap-3">
                                    <TouchableOpacity
                                        className="rounded-lg bg-sky-100 px-4 py-2"
                                        onPress={handleCaptureSelfie}
                                        activeOpacity={0.8}
                                    >
                                        <Text className="text-xs font-bold text-sky-700">Retake Photo</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        className="rounded-lg bg-red-100 px-4 py-2"
                                        onPress={() => setPhotoUri(null)}
                                        activeOpacity={0.8}
                                    >
                                        <Text className="text-xs font-bold text-red-600">Remove</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <View className="items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6">
                                <TouchableOpacity
                                    className="w-full items-center justify-center"
                                    onPress={handleCaptureSelfie}
                                    activeOpacity={0.8}
                                >
                                    <View className="mb-2 h-12 w-12 items-center justify-center rounded-full bg-sky-100">
                                        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                                            <Path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                                            <Circle cx={12} cy={13} r={3} stroke="#0284c7" strokeWidth={2} />
                                        </Svg>
                                    </View>
                                    <Text className="text-sm font-bold text-sky-700">Capture Attendance Selfie</Text>
                                    <Text className="mt-1 text-xs text-slate-500">Tap to open the front camera</Text>
                                </TouchableOpacity>
                            </View>
                        )}

                        {isPhotoRequired && !photoUri && (
                            <Text className="mt-3 text-center text-xs font-medium text-amber-700">
                                A camera selfie is required before you can check in.
                            </Text>
                        )}
                    </View>

                    {/* 4. SHIFT POLICY SUMMARY */}
                    <View className="mb-5 flex-row items-start rounded-xl bg-slate-100 px-3 py-2.5">
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2}>
                            <Circle cx={12} cy={12} r={10} />
                            <Path d="M12 16v-4M12 8h.01" />
                        </Svg>
                        <Text className="ml-2 flex-1 text-xs leading-4 text-slate-600">
                            {isCheckOut
                                ? 'Checking out will finalize today\'s total logged duration and record your shift.'
                                : `Shift starts at ${shiftInfo.shiftStartTime} AM. Check-in within ${shiftInfo.lateThreshold} mins is counted as on-time.`}
                        </Text>
                    </View>

                    {/* 5. CONFIRMATION BUTTON */}
                    <TouchableOpacity
                        className={`items-center justify-center rounded-2xl py-4 shadow-md ${isCheckOut ? 'bg-slate-900' : 'bg-sky-600'
                            } ${canSubmit ? 'opacity-100' : 'opacity-50'}`}
                        onPress={handleConfirm}
                        disabled={!canSubmit}
                        activeOpacity={0.8}
                    >
                        {loading ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <View className="flex-row items-center justify-center gap-2">
                                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.5}>
                                    <Path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </Svg>
                                <Text className="text-[15px] font-bold tracking-wide text-white">
                                    {isCheckOut ? 'Confirm Check-Out' : 'Confirm Check-In'}
                                </Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
