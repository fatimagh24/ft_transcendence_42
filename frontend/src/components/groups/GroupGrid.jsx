import GroupCard from './GroupCard';
import GroupListRow from './GroupListRow';
import { GroupAction } from '../common/CardActionButton';

/**
 * Groups as cards in a grid, or as rows when `layout` is 'list' (My groups, Explore).
 * A click opens the group with `onSelect`; the button is its GroupAction.
 */
export default function GroupGrid({ groups, layout, details = false, onSelect, onJoin, onOpenWorkspace, onPinBlocked }) {
  const Item = layout === 'list' ? GroupListRow : GroupCard;
  return (
    <div className={layout === 'list' ? 'flex flex-col gap-3' : 'grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6'}>
      {groups.map((group) => (
        <Item
          key={group.id}
          group={group}
          details={details}
          onOpen={() => onSelect?.(group)}
          onPinBlocked={onPinBlocked}
          action={<GroupAction group={group} onJoin={onJoin} onOpenWorkspace={onOpenWorkspace} />}
        />
      ))}
    </div>
  );
}
