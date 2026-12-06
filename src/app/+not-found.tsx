import { Link } from 'expo-router';
import { Text, View } from 'react-native';

export default function NotFoundScreen() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Text>Página não encontrada — gestEscola</Text>
      <Link href="/(auth)/login"><Text>Voltar ao início</Text></Link>
    </View>
  );
}
