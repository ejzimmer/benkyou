import {
  useMatch,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { PageHeading } from '../../ui/PageHeading';
import { CardEditor } from './CardEditor';
import './CardEditPage.css';

export function CardEditPage() {
  const { cardId: cardIdParam = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isNewRoute = useMatch({ path: '/cards/new', end: true });
  const cardId = cardIdParam ? decodeURIComponent(cardIdParam) : '';
  const isNew = Boolean(isNewRoute) || cardId === 'new' || !cardId;
  const backTo = '/cards';

  return (
    <div className="page">
      <header className="header app-header">
        <PageHeading backTo={backTo} backLabel="戻る">
          {isNew ? '新規カード' : 'カード編集'}
        </PageHeading>
      </header>
      <CardEditor
        key={isNew ? 'new' : cardId}
        cardId={isNew ? null : cardId}
        newCardKind={
          searchParams.get('vocab') === '0' ? 'grammar' : 'vocabulary'
        }
        newGrammar={{
          sentenceWithGap: searchParams.get('sentence') ?? '',
          construction: searchParams.get('answer') ?? '',
        }}
        onDone={() => navigate(backTo)}
      />
    </div>
  );
}
