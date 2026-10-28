// frontend/src/components/PersonaBar.tsx
import React, { useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { colors } from '../theme/colors';
import { setAuthToken, setActiveRole, apiFetch } from '../api/client';

const PERSONAS = [
    { label: 'Employee', email: 'employee.01@feathrtech.internal', role: 'Employee' },
    { label: 'Manager', email: 'manager.01@feathrtech.internal', role: 'Reporting Manager' },
    { label: 'Project Mgr', email: 'pm.01@feathrtech.internal', role: 'Project Manager' },
    { label: 'HR Admin', email: 'hr.admin.01@feathrtech.internal', role: 'HR Admin' },
    { label: 'Super Admin', email: 'super.admin@feathrtech.internal', role: 'Super Admin' },
];

interface PersonaBarProps {
    currentRole: string;
    onPersonaChange: (role: string, name: string) => void;
}

export const PersonaBar: React.FC<PersonaBarProps> = ({ currentRole, onPersonaChange }) => {
    const [activeEmail, setActiveEmail] = useState(PERSONAS[0].email);

    const handleSelect = async (p: typeof PERSONAS[0]) => {
        setActiveEmail(p.email);
        setActiveRole(p.role);

        // Perform backend login to fetch real JWT token
        const res = await apiFetch<{ accessToken: string; user: { fullName: string; role: string } }>(
            '/api/v1/auth/login',
            {
                method: 'POST',
                body: JSON.stringify({ email: p.email, password: 'password123' }),
            },
        );

        if (res.success && res.data?.accessToken) {
            setAuthToken(res.data.accessToken);
            onPersonaChange(p.role, res.data.user?.fullName || p.label);
        } else {
            // Dev fallback
            onPersonaChange(p.role, p.label);
        }
    };

    return (
        <View style={styles.bar}>
            <Text style={styles.barLabel}>PERSONA:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.list}>
                {PERSONAS.map((p) => {
                    const isSelected = activeEmail === p.email;
                    return (
                        <TouchableOpacity
                            key={p.email}
                            style={[styles.pill, isSelected && styles.pillActive]}
                            onPress={() => handleSelect(p)}
                        >
                            <Text style={[styles.pillText, isSelected && styles.pillTextActive]}>
                                {p.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    bar: {
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderColor: colors.border,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    barLabel: {
        fontSize: 10,
        fontWeight: '800',
        color: colors.textMuted,
        marginRight: 8,
        letterSpacing: 0.5,
    },
    list: {
        flexDirection: 'row',
        gap: 6,
    },
    pill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 14,
        backgroundColor: colors.surfaceSubtle,
        borderWidth: 1,
        borderColor: colors.border,
    },
    pillActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    pillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    pillTextActive: {
        color: colors.textInverse,
    },
});
