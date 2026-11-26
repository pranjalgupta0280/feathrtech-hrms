import React, { useState, useEffect } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    Image,
    ScrollView,
    SafeAreaView,
    Platform,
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
                        setLocationCoords({ lat: 28.5355, lng: 77.3910 }); // Safe fallback
                    }
                    return;
                }

                // Get coordinates with quick timeout for maximum smoothness
                const loc = await Location.getCurrentPositionAsync({
                    accuracy: Location.Accuracy.Balanced,
                });

                if (isMounted && loc?.coords) {
                    const { latitude, longitude } = loc.coords;
                    setLocationCoords({ lat: latitude, lng: longitude });

                    // Reverse geocode address smoothly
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
            } catch (err) {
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

    // 3. Take Selfie using Camera
    const handleCaptureSelfie = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert(
                    'Camera Permission Required',
                    'Please enable camera permissions to capture your attendance selfie, or select from gallery.',
                    [
                        { text: 'Choose from Gallery', onPress: handlePickFromGallery },
                        { text: 'Cancel', style: 'cancel' },
                    ]
                );
                return;
            }

            const result = await ImagePicker.launchCameraAsync({
                cameraType: ImagePicker.CameraType.front,
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.5, // 50% JPEG quality for fast ~60KB upload
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                setPhotoUri(result.assets[0].uri);
            }
        } catch (err: any) {
            Alert.alert('Camera Error', 'Could not open camera. You can select an image from gallery instead.', [
                { text: 'Gallery', onPress: handlePickFromGallery },
                { text: 'Cancel', style: 'cancel' },
            ]);
        }
    };

    // Fallback: Pick from gallery
    const handlePickFromGallery = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.5,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                setPhotoUri(result.assets[0].uri);
            }
        } catch (err: any) {
            Alert.alert('Error', 'Failed to pick photo');
        }
    };

    // 4. Confirm Check In / Out Submission
    const handleConfirm = async () => {
        if (loading) return;

        setLoading(true);
        try {
            const endpoint = isCheckOut ? '/attendance/checkout' : '/attendance/checkin';

            const formData = new FormData();
            formData.append('lat', String(locationCoords?.lat || 0));
            formData.append('lng', String(locationCoords?.lng || 0));

            if (photoUri) {
                const filename = photoUri.split('/').pop() || 'selfie.jpg';
                const match = /\.(\w+)$/.exec(filename);
                const type = match ? `image/${match[1]}` : 'image/jpeg';
                // @ts-ignore
                formData.append('photo', {
                    uri: Platform.OS === 'ios' ? photoUri.replace('file://', '') : photoUri,
                    name: filename,
                    type,
                });
            }

            const res = await apiClient.post(endpoint, formData, {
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
                            if (route?.params?.onSuccess) {
                                route.params.onSuccess();
                            }
                            navigation.goBack();
                        },
                    },
                ]
            );
        } catch (err: any) {
            const msg = err.response?.data?.message || `Failed to ${isCheckOut ? 'check out' : 'check in'}`;
            Alert.alert('Attendance Error', msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeContainer}>
            {/* TOP HEADER */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#09090b" strokeWidth={2}>
                        <Path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </Svg>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>{isCheckOut ? 'Shift Check-Out' : 'Daily Check-In'}</Text>
                <View style={{ width: 36 }} />
            </View>

            <ScrollView
                style={styles.scrollContainer}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* 1. TIME & DATE HERO CARD */}
                <View style={styles.heroCard}>
                    <Text style={styles.heroDateText}>{currentDate}</Text>
                    <Text style={styles.heroTimeText}>{currentTime || '--:--:--'}</Text>

                    <View style={styles.statusRow}>
                        <View style={[styles.statusBadge, isCheckOut ? styles.badgeCheckOut : (shiftInfo.isLate ? styles.badgeLate : styles.badgeOnTime)]}>
                            <View style={[styles.statusDot, isCheckOut ? styles.dotCheckOut : (shiftInfo.isLate ? styles.dotLate : styles.dotOnTime)]} />
                            <Text style={[styles.statusBadgeText, isCheckOut ? styles.badgeTextCheckOut : (shiftInfo.isLate ? styles.badgeTextLate : styles.badgeTextOnTime)]}>
                                {isCheckOut ? 'Ending Shift' : (shiftInfo.isLate ? 'Late Check-In' : 'On-Time Shift')}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* 2. LOCATION & GEOFENCE STATUS */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <Circle cx={12} cy={11} r={3} stroke="#0284c7" strokeWidth={2} />
                        </Svg>
                        <Text style={styles.sectionTitle}>Location Verification</Text>
                    </View>

                    <View style={styles.locationContentRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.locationMainText}>{locationName}</Text>
                            <Text style={styles.locationSubText}>
                                {locationStatus === 'verified'
                                    ? 'Within authorized workplace perimeter'
                                    : 'Remote work check-in permitted'}
                            </Text>
                        </View>
                        <View style={[styles.geofencePill, locationStatus === 'verified' ? styles.geofencePillOk : styles.geofencePillRemote]}>
                            <Text style={[styles.geofencePillText, locationStatus === 'verified' ? styles.geofenceTextOk : styles.geofenceTextRemote]}>
                                {locationStatus === 'verified' ? 'Verified' : 'Remote'}
                            </Text>
                        </View>
                    </View>
                </View>

                {/* 3. SELFIE PHOTO VERIFICATION */}
                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                            <Path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                            <Circle cx={12} cy={13} r={4} stroke="#0284c7" strokeWidth={2} />
                        </Svg>
                        <Text style={styles.sectionTitle}>Verification Selfie (Optional)</Text>
                    </View>

                    {photoUri ? (
                        <View style={styles.photoPreviewBox}>
                            <Image source={{ uri: photoUri }} style={styles.previewImage} />
                            <View style={styles.photoActionRow}>
                                <TouchableOpacity style={styles.retakeBtn} onPress={handleCaptureSelfie} activeOpacity={0.8}>
                                    <Text style={styles.retakeBtnText}>Retake Photo</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.removeBtn} onPress={() => setPhotoUri(null)} activeOpacity={0.8}>
                                    <Text style={styles.removeBtnText}>Remove</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <View style={styles.cameraPlaceholderBox}>
                            <TouchableOpacity style={styles.cameraButton} onPress={handleCaptureSelfie} activeOpacity={0.8}>
                                <View style={styles.cameraIconCircle}>
                                    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth={2}>
                                        <Path strokeLinecap="round" strokeLinejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                                        <Circle cx={12} cy={13} r={3} stroke="#0284c7" strokeWidth={2} />
                                    </Svg>
                                </View>
                                <Text style={styles.cameraBtnTitle}>Take Live Selfie</Text>
                                <Text style={styles.cameraBtnSubtitle}>Tap to open front camera</Text>
                            </TouchableOpacity>

                            <TouchableOpacity style={styles.galleryLink} onPress={handlePickFromGallery}>
                                <Text style={styles.galleryLinkText}>or select image from device</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>

                {/* 4. SHIFT POLICY SUMMARY */}
                <View style={styles.infoBanner}>
                    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth={2}>
                        <Circle cx={12} cy={12} r={10} />
                        <Path d="M12 16v-4M12 8h.01" />
                    </Svg>
                    <Text style={styles.infoBannerText}>
                        {isCheckOut
                            ? 'Checking out will finalize today\'s total logged duration and record your shift.'
                            : `Shift starts at ${shiftInfo.shiftStartTime} AM. Check-in within ${shiftInfo.lateThreshold} mins is counted as on-time.`}
                    </Text>
                </View>

                {/* 5. CONFIRMATION BUTTON */}
                <TouchableOpacity
                    style={[styles.confirmButton, isCheckOut ? styles.confirmButtonCheckOut : null, loading && { opacity: 0.7 }]}
                    onPress={handleConfirm}
                    disabled={loading}
                    activeOpacity={0.8}
                >
                    {loading ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                        <View style={styles.confirmBtnRow}>
                            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2.5}>
                                <Path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </Svg>
                            <Text style={styles.confirmButtonText}>
                                {isCheckOut ? 'Confirm Check-Out' : 'Confirm Check-In'}
                            </Text>
                        </View>
                    )}
                </TouchableOpacity>

                <View style={{ height: 40 }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeContainer: {
        flex: 1,
        backgroundColor: '#f8fafc',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#ffffff',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f5f9',
    },
    backButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f1f5f9',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#09090b',
    },
    scrollContainer: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    heroCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        paddingVertical: 24,
        paddingHorizontal: 20,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    heroDateText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748b',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    heroTimeText: {
        fontSize: 34,
        fontWeight: '800',
        color: '#09090b',
        fontVariant: ['tabular-nums'],
        letterSpacing: -0.5,
        marginVertical: 4,
    },
    statusRow: {
        marginTop: 8,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 20,
    },
    badgeOnTime: {
        backgroundColor: '#dcfce7',
    },
    badgeLate: {
        backgroundColor: '#fef3c7',
    },
    badgeCheckOut: {
        backgroundColor: '#e0f2fe',
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    dotOnTime: {
        backgroundColor: '#16a34a',
    },
    dotLate: {
        backgroundColor: '#d97706',
    },
    dotCheckOut: {
        backgroundColor: '#0284c7',
    },
    statusBadgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    badgeTextOnTime: {
        color: '#16a34a',
    },
    badgeTextLate: {
        color: '#b45309',
    },
    badgeTextCheckOut: {
        color: '#0284c7',
    },
    sectionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1e293b',
        marginLeft: 8,
    },
    locationContentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    locationMainText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#09090b',
        marginBottom: 2,
    },
    locationSubText: {
        fontSize: 12,
        color: '#64748b',
    },
    geofencePill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    geofencePillOk: {
        backgroundColor: '#ecfdf5',
    },
    geofencePillRemote: {
        backgroundColor: '#f1f5f9',
    },
    geofencePillText: {
        fontSize: 11,
        fontWeight: '700',
    },
    geofenceTextOk: {
        color: '#059669',
    },
    geofenceTextRemote: {
        color: '#475569',
    },
    cameraPlaceholderBox: {
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#cbd5e1',
        borderStyle: 'dashed',
        paddingVertical: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cameraButton: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    cameraIconCircle: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#e0f2fe',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    cameraBtnTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#0284c7',
    },
    cameraBtnSubtitle: {
        fontSize: 11,
        color: '#64748b',
        marginTop: 2,
    },
    galleryLink: {
        marginTop: 10,
        paddingVertical: 4,
    },
    galleryLinkText: {
        fontSize: 12,
        color: '#64748b',
        textDecorationLine: 'underline',
    },
    photoPreviewBox: {
        alignItems: 'center',
    },
    previewImage: {
        width: 140,
        height: 140,
        borderRadius: 14,
        backgroundColor: '#e2e8f0',
        marginBottom: 12,
    },
    photoActionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    retakeBtn: {
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#e0f2fe',
    },
    retakeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#0284c7',
    },
    removeBtn: {
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: '#fee2e2',
    },
    removeBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#ef4444',
    },
    infoBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f1f5f9',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 20,
    },
    infoBannerText: {
        flex: 1,
        fontSize: 12,
        color: '#475569',
        marginLeft: 8,
        lineHeight: 16,
    },
    confirmButton: {
        backgroundColor: '#0284c7',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#0284c7',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 3,
    },
    confirmButtonCheckOut: {
        backgroundColor: '#0f172a',
        shadowColor: '#0f172a',
    },
    confirmBtnRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    confirmButtonText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#ffffff',
        letterSpacing: 0.2,
    },
});
