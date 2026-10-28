// frontend/src/navigation/BottomTabs.tsx
import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity, SafeAreaView } from 'react-native';
import { colors } from '../theme/colors';

interface TabItem {
    name: string;
    label: string;
    icon: string;
}

const TABS: TabItem[] = [
    { name: 'Home', label: 'Home', icon: '🏠' },
    { name: 'Leave', label: 'Leave', icon: '📅' },
    { name: 'Tasks', label: 'Tasks', icon: '✓' },
    { name: 'Calendar', label: 'Calendar', icon: '📆' },
    { name: 'Approvals', label: 'Approvals', icon: '⚡' },
];

interface BottomTabsProps {
    currentTab: string;
    onSelectTab: (tab: string) => void;
}

export const BottomTabs: React.FC<BottomTabsProps> = ({ currentTab, onSelectTab }) => {
    return (
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.tabContainer}>
                {TABS.map((t) => {
                    const isActive = currentTab === t.name;
                    return (
                        <TouchableOpacity
                            key={t.name}
                            style={styles.tabButton}
                            onPress={() => onSelectTab(t.name)}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.tabIcon}>{t.icon}</Text>
                            <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                                {t.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        backgroundColor: colors.surface,
    },
    tabContainer: {
        flexDirection: 'row',
        height: 60,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
    },
    tabButton: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
    },
    tabIcon: {
        fontSize: 18,
        marginBottom: 2,
    },
    tabLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.tabInactive,
    },
    tabLabelActive: {
        color: colors.tabActive,
        fontWeight: '700',
    },
});
