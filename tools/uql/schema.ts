import { Entity, f, Field, ManyToOne, OneToMany } from 'uql-orm';

@Entity()
export class Company {
  @Field(f.number().autoIncrement()) id?: number;
  @Field(f.string()) name!: string;
  @OneToMany(() => User, { mappedBy: (user) => user.company }) users?: User[];
}

@Entity()
export class User {
  @Field(f.number().autoIncrement()) id?: number;
  @Field(f.string()) name!: string;
  @Field(f.string()) email!: string;
  @Field(f.references(() => Company).nullable()) companyId?: number | null;
  @Field(f.number().nullable()) createdAt?: number | null;
  @ManyToOne(() => Company, { references: (user) => user.companyId }) company?: Company;
}
