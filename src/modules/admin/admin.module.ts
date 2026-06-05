import { Module } from '@nestjs/common';
import { ProductsModule } from '../products/products.module';
import { AdminController } from './admin.controller';
import { AdminRepository } from './admin.repository';
import { AdminService } from './admin.service';

@Module({
  imports: [ProductsModule],
  controllers: [AdminController],
  providers: [AdminService, AdminRepository]
})
export class AdminModule {}
