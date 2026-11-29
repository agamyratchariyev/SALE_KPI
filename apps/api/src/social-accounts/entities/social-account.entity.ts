import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

import { AuditedEntity } from '../../audit/audited-entity.js';

/**
 * A social media account of the company (migration 1799705500000, docs/SOCIAL_KPI.md). The
 * responsible employee sees the account's progress and publications.
 */
@Entity({ name: 'social_accounts', schema: 'dbo' })
@Index('UX_social_accounts_platform_username', ['platform', 'username'], {
  unique: true,
  where: '[username] IS NOT NULL',
})
export class SocialAccountEntity extends AuditedEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'id' })
  id: string;

  @Column({ name: 'responsible_employee_id', type: 'uniqueidentifier', nullable: true })
  responsibleEmployeeId: string | null;

  @Column({ name: 'platform', type: 'nvarchar', length: 16 })
  platform: 'instagram' | 'tiktok';

  @Column({ name: 'display_name', type: 'nvarchar', length: 100 })
  displayName: string;

  @Column({ name: 'username', type: 'nvarchar', length: 100, nullable: true })
  username: string | null;

  @Column({ name: 'profile_url', type: 'nvarchar', length: 500, nullable: true })
  profileUrl: string | null;

  @Column({ name: 'avatar_file_id', type: 'uniqueidentifier', nullable: true })
  avatarFileId: string | null;

  @Column({ name: 'is_active', type: 'bit', default: true })
  isActive: boolean;
}
