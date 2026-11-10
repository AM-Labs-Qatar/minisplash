import {loadRequestClub} from '../../lib/infrastructure/store/load-public';
import {quoteState} from '../../lib/booking/wizard';
import {BookFrame} from './shell';
import {DateEntry} from './date-entry';
export const dynamic='force-dynamic';
export default async function BookingEntry(){return <BookFrame><DateEntry state={quoteState(await loadRequestClub())}/></BookFrame>}
