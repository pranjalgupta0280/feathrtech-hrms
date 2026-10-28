// frontend/App.tsx
import React, { useState } from 'react';
import { StyleSheet, View, SafeAreaView, Platform, StatusBar } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { colors } from './src/theme/colors';
import { PersonaBar } from './src/components/PersonaBar';
import { BottomTabs } from './src/navigation/BottomTabs';
import { HomeScreen } from './src/screens/HomeScreen';
import { LeaveScreen } from './src/screens/LeaveScreen';
import { ApprovalsScreen } from './src/screens/ApprovalsScreen';
import { TasksScreen } from './src/screens/TasksScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';

export default function App() {
    const [currentTab, setCurrentTab] = useState('Home');
    const [currentRole, setCurrentRole] = useState('Employee');
    const [currentUserName, setCurrentUserName] = useState('Employee Test 1');

    const handlePersonaChange = (role: string, name: string) => {
        setCurrentRole(role);
        setCurrentUserName(name);
    };

    const renderScreen = () => {
        switch (currentTab) {
            case 'Home':
                return <HomeScreen onNavigate={setCurrentTab} currentUserName={currentUserName} />;
            case 'Leave':
                return <LeaveScreen />;
            case 'Tasks':
                return <TasksScreen />;
            case 'Calendar':
                return <CalendarScreen />;
            case 'Approvals':
                return <ApprovalsScreen />;
            default:
                return <HomeScreen onNavigate={setCurrentTab} currentUserName={currentUserName} />;
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <ExpoStatusBar style="dark" />
            <PersonaBar currentRole={currentRole} onPersonaChange={handlePersonaChange} />
            <View style={styles.screenContainer}>{renderScreen()}</View>
            <BottomTabs currentTab={currentTab} onSelectTab={setCurrentTab} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.surface,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    screenContainer: {
        flex: 1,
        backgroundColor: colors.background,
    },
});
