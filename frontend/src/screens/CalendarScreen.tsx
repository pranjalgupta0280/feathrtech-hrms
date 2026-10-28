// frontend/src/screens/CalendarScreen.tsx
import React, { useState } from 'react';
import { StyleSheet, View, Text, ScrollView, Alert } from 'react-native';
import { colors } from '../theme/colors';
import { ActionButton } from '../components/ActionButton';

export const CalendarScreen: React.FC = () => {
    const [rsvpState, setRsvpState] = useState<'attending' | 'not_attending' | null>(null);

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.content}>
            <View style={styles.topRow}>
                <View>
                    <Text style={styles.title}>Company Calendar</Text>
                    <Text style={styles.subTitle}>Holidays, events & celebrations</Text>
                </View>
                <ActionButton
                    title="Download PDF"
                    variant="outline"
                    size="sm"
                    onPress={() => Alert.alert('Download', 'Downloading Official 2026 Holiday Calendar PDF')}
                />
            </View>

            {/* Quick Action Buttons */}
            <View style={styles.actionGrid}>
                <ActionButton
                    title="+ Add Event"
                    variant="primary"
                    size="md"
                    style={styles.flexBtn}
                    onPress={() => Alert.alert('Event Form', 'Create Event modal ready for backend')}
                />
                <ActionButton
                    title="Claim Optional Holiday"
                    variant="secondary"
                    size="md"
                    style={styles.flexBtn}
                    onPress={() => Alert.alert('Optional Holiday', 'Pick from 2 allowed optional holidays')}
                />
            </View>

            {/* Event Card with RSVP Buttons */}
            <Text style={styles.sectionHeader}>UPCOMING EVENTS</Text>
            <View style={styles.eventCard}>
                <View style={styles.eventTag}>
                    <Text style={styles.eventTagText}>TOWN HALL</Text>
                </View>
                <Text style={styles.eventTitle}>Founders' Day 2026</Text>
                <Text style={styles.eventTime}>Wed 28 Oct 2026 • 04:00 PM (Auditorium & Online)</Text>
                <Text style={styles.eventDesc}>
                    Celebrating 6 years of FeathrTech! Morning town hall, team lunch, and awards.
                </Text>

                <View style={styles.rsvpBox}>
                    <Text style={styles.rsvpLabel}>Are you attending?</Text>
                    <View style={styles.rsvpButtons}>
                        <ActionButton
                            title="✓ Attending (84)"
                            variant={rsvpState === 'attending' ? 'primary' : 'secondary'}
                            size="sm"
                            style={styles.rsvpBtn}
                            onPress={() => setRsvpState('attending')}
                        />
                        <ActionButton
                            title="✗ Not Attending"
                            variant={rsvpState === 'not_attending' ? 'danger' : 'secondary'}
                            size="sm"
                            style={styles.rsvpBtn}
                            onPress={() => setRsvpState('not_attending')}
                        />
                    </View>
                </View>
            </View>

            {/* Celebrations Preview */}
            <Text style={styles.sectionHeader}>CELEBRATIONS THIS WEEK</Text>
            <View style={styles.celebrationCard}>
                <View style={styles.celebrationInfo}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>NS</Text>
                    </View>
                    <View>
                        <Text style={styles.name}>Neha Sharma</Text>
                        <Text style={styles.meta}>Birthday today • Engineering</Text>
                    </View>
                </View>
                <ActionButton
                    title="🎉 Wish"
                    variant="outline"
                    size="sm"
                    onPress={() => Alert.alert('Wishes', 'Sent birthday greeting!')}
                />
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    subTitle: {
        fontSize: 13,
        color: colors.textMuted,
        marginTop: 2,
    },
    actionGrid: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 20,
    },
    flexBtn: {
        flex: 1,
    },
    sectionHeader: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.textMuted,
        letterSpacing: 0.5,
        marginBottom: 10,
    },
    eventCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        padding: 16,
        marginBottom: 20,
    },
    eventTag: {
        backgroundColor: colors.primaryLight,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        alignSelf: 'flex-start',
        marginBottom: 8,
    },
    eventTagText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.primary,
    },
    eventTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    eventTime: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 4,
    },
    eventDesc: {
        fontSize: 13,
        color: colors.textSecondary,
        marginTop: 8,
        lineHeight: 18,
    },
    rsvpBox: {
        backgroundColor: colors.surfaceSubtle,
        borderRadius: 10,
        padding: 12,
        marginTop: 14,
    },
    rsvpLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textPrimary,
        marginBottom: 8,
    },
    rsvpButtons: {
        flexDirection: 'row',
        gap: 8,
    },
    rsvpBtn: {
        flex: 1,
    },
    celebrationCard: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    celebrationInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.warningBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.warning,
    },
    name: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textPrimary,
    },
    meta: {
        fontSize: 12,
        color: colors.textSecondary,
    },
});
