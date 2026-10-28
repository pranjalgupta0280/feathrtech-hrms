// frontend/src/components/StatusBadge.tsx
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';

interface StatusBadgeProps {
    status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
    const s = (status || '').toLowerCase();

    let bg = colors.surfaceSubtle;
    let fg = colors.textSecondary;

    if (s.includes('approved')) {
        bg = colors.successBg;
        fg = colors.success;
    } else if (s.includes('pending')) {
        bg = colors.warningBg;
        fg = colors.warning;
    } else if (s.includes('rejected') || s.includes('cancelled')) {
        bg = colors.dangerBg;
        fg = colors.danger;
    }

    return (
        <View style={[styles.badge, { backgroundColor: bg }]}>
            <Text style={[styles.text, { color: fg }]}>{status}</Text>
        </View>
    );
};

const styles = StyleSheet.create({
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 12,
        alignSelf: 'flex-start',
    },
    text: {
        fontSize: 12,
        fontWeight: '600',
    },
});
