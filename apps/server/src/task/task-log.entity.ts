import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Task } from './task.entity';

export enum TaskLogStatus {
  SUCCESS = 'success',
  FAILURE = 'failure',
}

@Entity()
export class TaskLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  executionTime: Date;

  @Column({
    type: 'enum',
    enum: TaskLogStatus,
  })
  status: TaskLogStatus;

  @Column({ type: 'int', nullable: true })
  httpStatus: number | null;

  @Column({ type: 'int', nullable: true })
  responseTimeMs: number | null;

  @Column({ type: 'jsonb', nullable: true })
  responseBody: any;

  @Column({ type: 'jsonb', nullable: true })
  payloadSnapshot: any;

  @Column({ default: 0 })
  retryCount: number;

  @Column({ type: 'text', nullable: true })
  message: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Task, (task) => task.logs)
  task: Task;
}
