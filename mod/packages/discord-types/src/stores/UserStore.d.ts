import { FluxStore, User } from "..";


export interface UserStoreSnapshot {

    version: number;
    data: {

        users: User[];
    };
}

export class UserStore extends FluxStore {

    filter(filter: (user: User) => boolean, sort?: boolean): User[];

    findByTag(username: string, discriminator?: string | null): User | undefined;

    forEach(action: (user: User) => boolean | void): void;
    getCurrentUser(): User;
    getUser(userId: string): User;

    getUsers(): Record<string, User>;

    getUserStoreVersion(): number;

    takeSnapshot(): UserStoreSnapshot;
}
