import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

const ACTIVE   = "#E8002D";
const INACTIVE = "#555555";
const BAR_BG   = "#111111";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

interface TabConfig {
  name: string;
  label: string;
  icon: IoniconName;
  iconActive: IoniconName;
}

const TABS: TabConfig[] = [
  { name: "index",       label: "Home",    icon: "home-outline",   iconActive: "home"          },
  { name: "predict",     label: "Predict", icon: "flag-outline",   iconActive: "flag"          },
  { name: "leaderboard", label: "Board",   icon: "trophy-outline", iconActive: "trophy"        },
  { name: "history",     label: "History", icon: "time-outline",   iconActive: "time"          },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: ACTIVE,
        tabBarInactiveTintColor: INACTIVE,
        tabBarStyle: {
          backgroundColor: BAR_BG,
          borderTopWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginBottom: 2,
        },
      }}
    >
      {TABS.map(({ name, label, icon, iconActive }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: label,
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons
                name={focused ? iconActive : icon}
                size={size}
                color={color}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
