import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

import { AuditedEntity } from '../../audit/audited-entity.js';

/**
 * Follower count of a social account at one measurement time (migration 1799705600000).
 * Follower growth is computed from these rows.
 */
@Entity({ name: 'social_account_follower_snapshots', schema: 'dbo' })
@Index('UX_social_account_follower_snapshots_account_time', ['socialAccountId', 'measuredAt'], {
  unique: true,
})
export class SocialAccountFollowerSnapshotEntity extends AuditedEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'social_account_id', type: 'uniqueidentifier' })
  socialAccountId: string;

  /** UTC. */
  @Column({ name: 'measured_at', type: 'datetime2', precision: 3, utc: true })
  measuredAt: Date;

  @Column({ name: 'follower_count', type: 'int' })
  followerCount: number;
}
