import { Redirect } from 'expo-router';
import { useSession } from '../../lib/session';

/** Super Admin opens on whoever is waiting for an answer, or on the switches when nobody is. */
export default function Admin() { const { me } = useSession(); return <Redirect href={`/admin/${me.accessWaiting > 0 ? 'access' : 'modules'}`} />; }
